//! Orders catalog search results so the app a person meant comes first.
//! winget returns matches in catalog order, where "Visual Studio Code" can sit below twenty extensions.

use super::Package;

/// Best matches first: exact name, exact id, name starting with the query, the query as a word, then the rest.
/// Ties go to the winget catalog over the Store, then to shorter names.
pub fn best_first(mut packages: Vec<Package>, query: &str) -> Vec<Package> {
    let query = query.trim().to_lowercase();
    packages.sort_by_cached_key(|p| {
        let from_store = !p.source.eq_ignore_ascii_case("winget");
        (score(p, &query), from_store, p.name.len(), p.name.to_lowercase())
    });
    packages
}

/// Lower is better.
fn score(package: &Package, query: &str) -> u8 {
    let name = package.name.to_lowercase();
    let id = package.id.to_lowercase();
    let id_last_part = id.rsplit('.').next().unwrap_or(&id);

    if name == query {
        return 0;
    }
    if id == query || id_last_part == query {
        return 1;
    }
    if name.starts_with(&format!("{query} ")) || name.starts_with(&format!("{query}-")) {
        return 2;
    }
    if name.starts_with(query) {
        return 3;
    }
    if format!(" {name} ").contains(&format!(" {query} ")) {
        return 4;
    }
    if name.contains(query) {
        return 5;
    }
    if id_last_part.starts_with(query) {
        return 6;
    }
    7
}

#[cfg(test)]
mod tests {
    use super::*;

    fn package(name: &str, id: &str, source: &str) -> Package {
        Package {
            name: name.into(),
            id: id.into(),
            version: "1.0".into(),
            available: None,
            source: source.into(),
        }
    }

    fn names(packages: &[Package]) -> Vec<&str> {
        packages.iter().map(|p| p.name.as_str()).collect()
    }

    #[test]
    fn exact_name_beats_names_that_only_contain_the_query() {
        let found = vec![
            package("Discord PTB", "Discord.Discord.PTB", "winget"),
            package("BetterDiscord", "BetterDiscord.BetterDiscord", "winget"),
            package("Discord", "Discord.Discord", "winget"),
        ];
        assert_eq!(
            names(&best_first(found, "discord")),
            ["Discord", "Discord PTB", "BetterDiscord"]
        );
    }

    #[test]
    fn the_last_part_of_the_id_counts_as_an_exact_match() {
        let found = vec![
            package("Some VS Code Theme", "X.Theme", "winget"),
            package("Visual Studio Code", "Microsoft.VSCode", "winget"),
        ];
        assert_eq!(names(&best_first(found, "vscode"))[0], "Visual Studio Code");
    }

    #[test]
    fn winget_wins_a_tie_with_the_store() {
        let found = vec![
            package("Spotify", "9NCBCSZSJRSB", "msstore"),
            package("Spotify", "Spotify.Spotify", "winget"),
        ];
        assert_eq!(best_first(found, "spotify")[0].source, "winget");
    }
}
