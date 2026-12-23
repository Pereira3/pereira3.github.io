//! Turns Spotify's raw `platform` strings into a device family and a short label.

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Family {
    Windows,
    Mac,
    Linux,
    Android,
    Ios,
    Web,
    Console,
    Tv,
    Speaker,
    Car,
    Other,
    Unknown,
}

impl Family {
    pub const ALL: [Family; 12] = [
        Family::Windows,
        Family::Mac,
        Family::Linux,
        Family::Android,
        Family::Ios,
        Family::Web,
        Family::Console,
        Family::Tv,
        Family::Speaker,
        Family::Car,
        Family::Other,
        Family::Unknown,
    ];
    pub fn name(self) -> &'static str {
        match self {
            Family::Windows => "Windows",
            Family::Mac => "macOS",
            Family::Linux => "Linux",
            Family::Android => "Android",
            Family::Ios => "iPhone / iPad",
            Family::Web => "Web player",
            Family::Console => "Game console",
            Family::Tv => "TV",
            Family::Speaker => "Speaker / cast",
            Family::Car => "Car",
            Family::Other => "Other",
            Family::Unknown => "Unknown",
        }
    }
    pub fn index(self) -> usize {
        Family::ALL.iter().position(|f| *f == self).unwrap_or(11)
    }
}

/// Text inside the first pair of parentheses, if any.
fn paren(raw: &str) -> Option<&str> {
    let a = raw.find('(')?;
    let b = raw.rfind(')')?;
    (b > a).then(|| raw[a + 1..b].trim())
}

pub fn classify(raw: &str) -> (Family, String) {
    let l = raw.to_lowercase();
    let head = raw.split('(').next().unwrap_or(raw).trim();
    let has = |s: &str| l.contains(s);

    if l.is_empty() || l == "unknown" || l == "not_applicable" {
        return (Family::Unknown, "Unknown".into());
    }
    if has("web_player") || has("webplayer") || has("web player") {
        let browser = ["firefox", "chrome", "safari", "edge", "opera"]
            .iter()
            .find(|b| has(b))
            .map(|b| format!("Web player ({b})"))
            .unwrap_or_else(|| "Web player".into());
        return (Family::Web, browser);
    }
    if has("sony_tv;ps") || has("playstation") || has("ps3") || has("ps4") || has("ps5") || has("xbox") {
        let label = if has("xbox") { "Xbox" } else { "PlayStation" };
        return (Family::Console, label.into());
    }
    if has("android") {
        let tablet = has("tablet");
        let tv = has("android-tv") || has("android_tv") || has("androidtv");
        let model = paren(raw).filter(|m| !m.is_empty());
        let base = if tv { "Android TV" } else if tablet { "Android tablet" } else { "Android" };
        let label = match model {
            Some(m) => format!("{base} · {}", m.replace(',', "")),
            None => base.into(),
        };
        return (if tv { Family::Tv } else { Family::Android }, label);
    }
    if has("ios") || has("iphone") || has("ipad") || has("ipod") {
        let label = match paren(raw).filter(|m| !m.is_empty()) {
            Some(m) => format!("iOS · {m}"),
            None => "iOS".into(),
        };
        return (Family::Ios, label);
    }
    if has("windows") {
        // "Windows 10 (10.0.19045; x64)" becomes "Windows 10".
        let label = if head.len() > 7 { head.to_string() } else { "Windows".into() };
        return (Family::Windows, label);
    }
    if has("os x") || has("osx") || has("macos") || l == "mac" {
        return (Family::Mac, "macOS".into());
    }
    if has("linux") {
        return (Family::Linux, "Linux".into());
    }
    if has("tizen") || has("webos") || has("roku") || has("fire_tv") || has("apple_tv") || has("tvos") || has("_tv") || has(" tv") || has("chromecast_tv") {
        return (Family::Tv, short(raw));
    }
    if has("cast") || has("sonos") || has("speaker") || has("echo") || has("google_home") || has("avr") || has("bose") {
        return (Family::Speaker, short(raw));
    }
    if has("car") || has("tesla") || has("automotive") || has("android_auto") {
        return (Family::Car, short(raw));
    }
    (Family::Other, short(raw))
}

fn short(raw: &str) -> String {
    let s = raw.strip_prefix("Partner ").unwrap_or(raw);
    let s: String = s.chars().take(48).collect();
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn families() {
        assert_eq!(classify("windows").0, Family::Windows);
        assert_eq!(classify("Windows 10 (10.0.19045; x64)"), (Family::Windows, "Windows 10".into()));
        assert_eq!(classify("Android OS 9 API 28 (acme, Phone-1)"), (Family::Android, "Android · acme Phone-1".into()));
        assert_eq!(classify("Android-tablet OS 4.2.2 API 17 (acme, Tab)").1, "Android tablet · acme Tab");
        assert_eq!(classify("web_player windows 10;firefox 99.0;desktop").0, Family::Web);
        assert_eq!(classify("Partner SCEI sony_tv;ps4;abc").0, Family::Console);
        assert_eq!(classify("OS X 10.15.7 [x86 8]").0, Family::Mac);
        assert_eq!(classify("iOS 16.1 (iPhone12,1)").0, Family::Ios);
        assert_eq!(classify("unknown").0, Family::Unknown);
        assert_eq!(classify("something new").0, Family::Other);
    }
}
