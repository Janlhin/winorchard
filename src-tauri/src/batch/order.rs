//! The order a batch runs in. Some installers close other programs while they work (through Windows' Restart
//! Manager): .NET and Visual C++ runtimes close apps that use them, which can include WinOrchard itself, and a
//! PowerShell update closes the PowerShell that runs winget. They go last, so whatever they close, the rest is done.

use crate::winget::Package;

/// Where an app goes in a batch: everything else first, then runtimes, then PowerShell.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Rank {
    Normal,
    Runtime,
    PowerShell,
}

const RUNTIME_ID_PREFIXES: [&str; 5] = [
    "microsoft.dotnet.",
    "microsoft.vcredist.",
    "microsoft.windowsappruntime",
    "microsoft.windowsdesktop",
    "microsoft.edgewebview2",
];

pub fn rank(package: &Package) -> Rank {
    let id = package.id.to_lowercase();
    if id == "microsoft.powershell" || id.starts_with("microsoft.powershell.") {
        return Rank::PowerShell;
    }
    if RUNTIME_ID_PREFIXES.iter().any(|prefix| id.starts_with(prefix)) {
        return Rank::Runtime;
    }
    let name = package.name.to_lowercase();
    let is_dotnet_runtime = name.contains(".net") && name.contains("runtime");
    if name.contains("visual c++") || is_dotnet_runtime {
        return Rank::Runtime;
    }
    Rank::Normal
}

/// Keeps the user's order, moving runtimes and then PowerShell to the end.
pub fn sort(mut packages: Vec<Package>) -> Vec<Package> {
    // A stable sort keeps the order within each rank.
    packages.sort_by_key(rank);
    packages
}

#[cfg(test)]
mod tests {
    use super::*;

    fn package(id: &str, name: &str) -> Package {
        Package {
            name: name.into(),
            id: id.into(),
            version: "1".into(),
            available: Some("2".into()),
            source: "winget".into(),
        }
    }

    #[test]
    fn runtimes_then_powershell_go_last_and_the_rest_keep_their_order() {
        let batch = vec![
            package("Microsoft.PowerShell", "PowerShell"),
            package("OBSProject.OBSStudio", "OBS Studio"),
            package(
                "Microsoft.DotNet.DesktopRuntime.8",
                "Microsoft .NET Windows Desktop Runtime",
            ),
            package("Mp3tag.Mp3tag", "Mp3tag"),
        ];
        let ids: Vec<String> = sort(batch).into_iter().map(|p| p.id).collect();
        assert_eq!(
            ids,
            [
                "OBSProject.OBSStudio",
                "Mp3tag.Mp3tag",
                "Microsoft.DotNet.DesktopRuntime.8",
                "Microsoft.PowerShell"
            ]
        );
    }

    #[test]
    fn runtimes_are_also_recognized_by_name() {
        assert_eq!(
            rank(&package("Some.Id", "Microsoft Visual C++ 2015-2022")),
            Rank::Runtime
        );
        assert_eq!(rank(&package("Other.Id", "Contoso .NET Runtime")), Rank::Runtime);
        assert_eq!(rank(&package("Microsoft.PowerToys", "PowerToys")), Rank::Normal);
    }
}
