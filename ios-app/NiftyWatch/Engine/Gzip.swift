import Foundation
import Compression

/// Gunzip for the replay-day assets (*.ticks.jsonl.gz, the same files the Android app ships).
/// RFC 1952: a header (with optional extra/name/comment/CRC fields), a raw DEFLATE stream, an 8-byte trailer.
enum Gzip {
    enum GzipError: Error { case notGzip, truncated, inflateFailed }

    static func gunzip(_ data: Data) throws -> Data {
        let b = [UInt8](data)
        guard b.count >= 18, b[0] == 0x1F, b[1] == 0x8B, b[2] == 8 else { throw GzipError.notGzip }
        let flags = b[3]
        var p = 10
        if flags & 0x04 != 0 { // FEXTRA
            guard p + 2 <= b.count else { throw GzipError.truncated }
            p += 2 + Int(b[p]) | (Int(b[p + 1]) << 8)
        }
        if flags & 0x08 != 0 { while p < b.count && b[p] != 0 { p += 1 }; p += 1 } // FNAME
        if flags & 0x10 != 0 { while p < b.count && b[p] != 0 { p += 1 }; p += 1 } // FCOMMENT
        if flags & 0x02 != 0 { p += 2 } // FHCRC
        guard p < b.count - 8 else { throw GzipError.truncated }
        let isize = Int(b[b.count - 4]) | Int(b[b.count - 3]) << 8 | Int(b[b.count - 2]) << 16 | Int(b[b.count - 1]) << 24
        let deflate = Data(b[p..<(b.count - 8)])
        // ISIZE is the size mod 2^32; our files are far below that, and it lets us size the buffer exactly
        let capacity = max(isize, 64)
        var out = Data(count: capacity)
        let written = out.withUnsafeMutableBytes { dst in
            deflate.withUnsafeBytes { src in
                compression_decode_buffer(dst.bindMemory(to: UInt8.self).baseAddress!, capacity,
                                          src.bindMemory(to: UInt8.self).baseAddress!, deflate.count, nil, COMPRESSION_ZLIB)
            }
        }
        guard written == isize else { throw GzipError.inflateFailed }
        return out.prefix(written)
    }
}
