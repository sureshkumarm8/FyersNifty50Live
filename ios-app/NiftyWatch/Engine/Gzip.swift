import Foundation
import Compression

/// Gzip encode/decode (RFC 1952) using Apple's Compression framework + IEEE CRC32.
/// Format: 10-byte header + raw DEFLATE stream (`COMPRESSION_ZLIB`) + 8-byte trailer (CRC32 + ISIZE).
enum Gzip {
    enum GzipError: Error { case notGzip, truncated, inflateFailed, deflateFailed }

    private static let crcTable: [UInt32] = (0..<256).map { i -> UInt32 in
        var c = UInt32(i)
        for _ in 0..<8 {
            c = (c & 1) != 0 ? (0xEDB88320 ^ (c >> 1)) : (c >> 1)
        }
        return c
    }

    static func crc32(_ data: Data) -> UInt32 {
        var crc: UInt32 = 0xFFFF_FFFF
        data.withUnsafeBytes { raw in
            for byte in raw.bindMemory(to: UInt8.self) {
                crc = crcTable[Int((crc ^ UInt32(byte)) & 0xFF)] ^ (crc >> 8)
            }
        }
        return crc ^ 0xFFFF_FFFF
    }

    static func gzip(_ data: Data) throws -> Data {
        var out = Data([0x1F, 0x8B, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFF])
        if data.isEmpty {
            // Valid empty raw DEFLATE block (BFINAL=1, BTYPE=01 fixed Huffman, end-of-block symbol 256)
            out.append(contentsOf: [0x03, 0x00])
        } else {
            let capacity = max(data.count + 128, 1024)
            var deflated = Data(count: capacity)
            let written = deflated.withUnsafeMutableBytes { dst in
                data.withUnsafeBytes { src in
                    compression_encode_buffer(
                        dst.bindMemory(to: UInt8.self).baseAddress!, capacity,
                        src.bindMemory(to: UInt8.self).baseAddress!, data.count,
                        nil, COMPRESSION_ZLIB
                    )
                }
            }
            guard written > 0 else { throw GzipError.deflateFailed }
            out.append(deflated.prefix(written))
        }
        let crc = crc32(data)
        let isize = UInt32(truncatingIfNeeded: data.count)
        for shift in [0, 8, 16, 24] { out.append(UInt8((crc >> shift) & 0xFF)) }
        for shift in [0, 8, 16, 24] { out.append(UInt8((isize >> shift) & 0xFF)) }
        return out
    }

    static func gunzip(_ data: Data) throws -> Data {
        let b = [UInt8](data)
        guard b.count >= 18, b[0] == 0x1F, b[1] == 0x8B, b[2] == 8 else { throw GzipError.notGzip }
        let flags = b[3]
        var p = 10
        if flags & 0x04 != 0 { // FEXTRA
            guard p + 2 <= b.count else { throw GzipError.truncated }
            p += 2 + (Int(b[p]) | (Int(b[p + 1]) << 8))
        }
        if flags & 0x08 != 0 { while p < b.count && b[p] != 0 { p += 1 }; p += 1 } // FNAME
        if flags & 0x10 != 0 { while p < b.count && b[p] != 0 { p += 1 }; p += 1 } // FCOMMENT
        if flags & 0x02 != 0 { p += 2 } // FHCRC
        guard p < b.count - 8 else { throw GzipError.truncated }
        let expectedCrc = UInt32(b[b.count - 8])
            | (UInt32(b[b.count - 7]) << 8)
            | (UInt32(b[b.count - 6]) << 16)
            | (UInt32(b[b.count - 5]) << 24)
        let isize = Int(b[b.count - 4])
            | (Int(b[b.count - 3]) << 8)
            | (Int(b[b.count - 2]) << 16)
            | (Int(b[b.count - 1]) << 24)
        if isize == 0 {
            guard expectedCrc == 0 else { throw GzipError.inflateFailed }
            return Data()
        }
        let deflate = Data(b[p..<(b.count - 8)])
        // ISIZE is the size mod 2^32; our files are far below that, and it lets us size the buffer exactly
        let capacity = max(isize, 64)
        var out = Data(count: capacity)
        let written = out.withUnsafeMutableBytes { dst in
            deflate.withUnsafeBytes { src in
                compression_decode_buffer(
                    dst.bindMemory(to: UInt8.self).baseAddress!, capacity,
                    src.bindMemory(to: UInt8.self).baseAddress!, deflate.count,
                    nil, COMPRESSION_ZLIB
                )
            }
        }
        guard written == isize else { throw GzipError.inflateFailed }
        let result = out.prefix(written)
        guard crc32(result) == expectedCrc else { throw GzipError.inflateFailed }
        return result
    }
}
