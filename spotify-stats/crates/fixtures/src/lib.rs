//! Fake Spotify exports with the real structure and invented content.
//!
//! Everything here is generated from a seed: artist and track names are
//! numbered placeholders, IP addresses come from the documentation ranges
//! (RFC 5737 / RFC 3849), and no value is taken from anyone's real export.

use std::fmt::Write as _;
use std::io::Write as _;
use std::path::Path;

pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Self {
        Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1)
    }
    pub fn next_u64(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }
    pub fn below(&mut self, n: u64) -> u64 {
        self.next_u64() % n.max(1)
    }
    pub fn chance(&mut self, percent: u64) -> bool {
        self.below(100) < percent
    }
}

/// Unix seconds to `YYYY-MM-DDTHH:MM:SSZ` or `YYYY-MM-DD HH:MM`.
pub fn stamp(ts: i64, account_style: bool) -> String {
    let days = ts.div_euclid(86_400);
    let secs = ts.rem_euclid(86_400);
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    let (h, mi, s) = (secs / 3600, secs % 3600 / 60, secs % 60);
    if account_style {
        format!("{y:04}-{m:02}-{d:02} {h:02}:{mi:02}")
    } else {
        format!("{y:04}-{m:02}-{d:02}T{h:02}:{mi:02}:{s:02}Z")
    }
}

const PLATFORMS: [&str; 6] = [
    "windows",
    "Windows 10 (10.0.00000; x64)",
    "android",
    "Android OS 13 API 33 (acme, Phone-1)",
    "linux",
    "web_player windows 10;firefox 100.0;desktop",
];

/// A JSON array of `n` extended-history records starting at `start`.
pub fn extended_json(seed: u64, n: usize, start: i64) -> String {
    let mut r = Rng::new(seed);
    let mut ts = start;
    let mut out = String::from("[");
    for i in 0..n {
        // Sessions: mostly back-to-back plays, sometimes a long break.
        ts += if r.chance(8) { 3600 * (2 + r.below(40) as i64) } else { 5 + r.below(20) as i64 };
        let skipped = r.chance(18);
        let ms = if skipped { r.below(25_000) } else { 120_000 + r.below(180_000) };
        ts += (ms / 1000) as i64;
        let artist = r.below(40).min(r.below(40));
        let track = r.below(12);
        let podcast = r.chance(3);
        let country = if r.chance(4) { "XB" } else { "XA" };
        let platform = PLATFORMS[r.below(PLATFORMS.len() as u64) as usize];
        if i > 0 {
            out.push(',');
        }
        let _ = write!(
            out,
            r#"{{"ts":"{}","platform":"{platform}","ms_played":{ms},"conn_country":"{country}","ip_addr":"203.0.113.{}","#,
            stamp(ts, false),
            r.below(255)
        );
        if podcast {
            let _ = write!(
                out,
                r#""master_metadata_track_name":null,"master_metadata_album_artist_name":null,"master_metadata_album_album_name":null,"spotify_track_uri":null,"episode_name":"Episode {track}","episode_show_name":"Show {}","spotify_episode_uri":"spotify:episode:fake{track:04}","#,
                artist % 5
            );
        } else {
            let _ = write!(
                out,
                r#""master_metadata_track_name":"Song {artist}-{track}","master_metadata_album_artist_name":"Artist {artist:02}","master_metadata_album_album_name":"Album {artist}-{}","spotify_track_uri":"spotify:track:{:0<22}","episode_name":null,"episode_show_name":null,"spotify_episode_uri":null,"#,
                track / 4,
                format!("fake{artist:02}{track:02}")
            );
        }
        let _ = write!(
            out,
            r#""audiobook_title":null,"audiobook_uri":null,"audiobook_chapter_uri":null,"audiobook_chapter_title":null,"reason_start":"{}","reason_end":"{}","shuffle":{},"skipped":{skipped},"offline":{},"offline_timestamp":null,"incognito_mode":{}}}"#,
            if r.chance(70) { "trackdone" } else { "clickrow" },
            if skipped { "fwdbtn" } else { "trackdone" },
            r.chance(50),
            r.chance(2),
            r.chance(1)
        );
    }
    out.push(']');
    out
}

/// A JSON array of `n` account-history music records starting at `start`.
pub fn account_json(seed: u64, n: usize, start: i64) -> String {
    let mut r = Rng::new(seed);
    let mut ts = start;
    let mut out = String::from("[");
    for i in 0..n {
        let ms = 20_000 + r.below(200_000);
        ts += 60 + (ms / 1000) as i64 + if r.chance(10) { 7200 } else { 0 };
        let artist = r.below(40);
        if i > 0 {
            out.push(',');
        }
        let _ = write!(
            out,
            r#"{{"endTime":"{}","artistName":"Artist {artist:02}","trackName":"Song {artist}-{}","msPlayed":{ms}}}"#,
            stamp(ts, true),
            r.below(12)
        );
    }
    out.push(']');
    out
}

pub fn playlist_json() -> String {
    let mut items = String::new();
    for t in 0..6 {
        let _ = write!(
            items,
            r#"{}{{"track":{{"trackName":"Song 3-{t}","artistName":"Artist 03","albumName":"Album 3-0","trackUri":"spotify:track:fake03{t:02}"}},"episode":null,"localTrack":null,"addedDate":"2021-01-0{}"}}"#,
            if t > 0 { "," } else { "" },
            t + 1
        );
    }
    // The change history as Spotify writes it: who changed what, and when. Seven
    // tracks were added over two months and one of them was taken out again.
    let track = |t: u32| format!(r#"{{"track":{{"trackName":"Song 3-{t}","artistName":"Artist 03","albumName":"Album 3-0","trackUri":"spotify:track:fake03{t:02}"}}}}"#);
    let added = |from: u32, to: u32| (from..to).map(track).collect::<Vec<_>>().join(",");
    let history = format!(
        r#"[{{"timestamp":"2021-01-01T10:00Z","author":"fake-user","operations":[{{"kind":"add","items":[{}]}}]}},{{"timestamp":"2021-02-01T09:30Z","author":"fake-user","operations":[{{"kind":"add","items":[{}]}},{{"kind":"remove","items":[{}]}},{{"kind":"update_list_attributes","changedAttributes":["description"]}}]}}]"#,
        added(0, 4),
        added(4, 7),
        track(6)
    );
    format!(r#"{{"playlists":[{{"name":"Fake playlist","lastModifiedDate":"2021-02-01","collaborators":[],"items":[{items}],"description":"A fake description","numberOfFollowers":2,"history":{history}}}]}}"#)
}

/// `Marquee.json`: the segment Spotify puts the listener in, artist by artist.
/// Three artists of the fake history and one it never plays.
pub fn marquee_json() -> String {
    r#"[{"artistName":"Artist 01","segment":"Super Listeners"},{"artistName":"Artist 02","segment":"Light listeners"},{"artistName":"Artist 03","segment":"Light listeners"},{"artistName":"Nobody","segment":"Previously Active Listeners"}]"#.to_string()
}

pub fn library_json() -> String {
    r#"{"tracks":[{"artist":"Artist 03","album":"Album 3-0","track":"Song 3-1","uri":"spotify:track:fake0301"},{"artist":"Nobody","album":"Nothing","track":"Never played","uri":"spotify:track:fake9999"}],"albums":[{"artist":"Artist 03","album":"Album 3-0","uri":"spotify:album:fake"}],"shows":[{"name":"Show 1","publisher":"Fake","uri":"spotify:show:fake"}],"episodes":[],"bannedTracks":[],"artists":[{"name":"Artist 03","uri":"spotify:artist:fake"}],"bannedArtists":[],"other":[]}"#.to_string()
}

/// 2020-01-01T00:00:00Z
pub const T2020: i64 = 1_577_836_800;
/// 2022-01-01T00:00:00Z
pub const T2022: i64 = 1_640_995_200;

/// The files of a fake export: extended history, account data, or both.
pub fn export_files(extended: bool, account: bool, records_per_file: usize) -> Vec<(String, Vec<u8>)> {
    let mut files = Vec::new();
    if extended {
        let d = "Spotify Extended Streaming History";
        files.push((format!("{d}/Streaming_History_Audio_2020.json"), extended_json(1, records_per_file, T2020).into_bytes()));
        files.push((format!("{d}/Streaming_History_Audio_2021.json"), extended_json(2, records_per_file, T2020 + 366 * 86_400).into_bytes()));
        files.push((format!("{d}/Streaming_History_Video_2021.json"), extended_json(3, 5, T2020 + 400 * 86_400).into_bytes()));
        files.push((format!("{d}/ReadMeFirst_ExtendedStreamingHistory.pdf"), b"%PDF-fake".to_vec()));
    }
    if account {
        let d = "Spotify Account Data";
        files.push((format!("{d}/StreamingHistory_music_0.json"), account_json(4, records_per_file, T2022).into_bytes()));
        files.push((format!("{d}/Playlist1.json"), playlist_json().into_bytes()));
        files.push((format!("{d}/YourLibrary.json"), library_json().into_bytes()));
        files.push((format!("{d}/Marquee.json"), marquee_json().into_bytes()));
        files.push((format!("{d}/SearchQueries.json"), br#"[{"searchQuery":"fake"}]"#.to_vec()));
        files.push((format!("{d}/Userdata.json"), br#"{"username":"fake"}"#.to_vec()));
    }
    files
}

/// Writes a zip with exactly the given names, however unsafe they are.
pub fn write_zip(path: &Path, files: &[(String, Vec<u8>)]) -> std::io::Result<()> {
    write_zip_to(std::fs::File::create(path)?, files).map(|_| ())
}

/// The same zip in memory, for callers that read from bytes.
pub fn zip_bytes(files: &[(String, Vec<u8>)]) -> std::io::Result<Vec<u8>> {
    write_zip_to(std::io::Cursor::new(Vec::new()), files).map(|c| c.into_inner())
}

/// A fake extended-history export of about `streams` records, split into
/// files of 15,000 records as real exports are (a single file that large
/// would be over the per-file limit).
pub fn large_extended_files(streams: usize) -> Vec<(String, Vec<u8>)> {
    const PER_FILE: usize = 15_000;
    let d = "Spotify Extended Streaming History";
    let count = streams.div_ceil(PER_FILE).max(1);
    // Spread the files over the years from 2012, so periods, years and
    // calendars have something to show.
    let step = 13 * 365 * 86_400 / count as i64;
    (0..count)
        .map(|i| {
            let start = T2020 - 8 * 365 * 86_400 + i as i64 * step;
            let records = PER_FILE.min(streams - (i * PER_FILE).min(streams)).max(1);
            // Each file gets its own artists and songs, so the name tables grow
            // with the export as they do in a real one.
            let json = extended_json(100 + i as u64, records, start).replace("Artist ", &format!("Artist {i}-")).replace("Song ", &format!("Song {i}-")).replace("Album ", &format!("Album {i}-"));
            (format!("{d}/Streaming_History_Audio_{i}.json"), json.into_bytes())
        })
        .collect()
}

fn write_zip_to<W: std::io::Write + std::io::Seek>(out: W, files: &[(String, Vec<u8>)]) -> std::io::Result<W> {
    let mut zw = zip::ZipWriter::new(out);
    let opts = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    for (name, bytes) in files {
        zw.start_file(name.as_str(), opts).map_err(std::io::Error::other)?;
        zw.write_all(bytes)?;
    }
    zw.finish().map_err(std::io::Error::other)
}
