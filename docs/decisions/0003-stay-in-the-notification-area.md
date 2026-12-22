# 0003: closing keeps WinOrchard in the notification area, without its window

**Decided:** 2026-12-22.

Closing the window leaves WinOrchard running behind an icon in the notification area; Quit in that icon's menu, or in
Settings, ends it. An idle window is destroyed when it closes and built again when it's opened. While something is
being updated it is only hidden, and destroyed once that work ends well.

**Why:** closing the window used to end a batch halfway, which people only noticed later. The web view holds almost
all of the app's memory (about 200 MB in 6 processes, against 8 MB for WinOrchard's own), so hiding an idle window
would keep that cost for nothing. No timer or check runs in the background: the process waits for Windows.

**Given up:** opening the window from the icon takes as long as starting the app's page, instead of appearing at once,
and it starts on the Updates tab. A window with a failure to show stays in memory until it has been opened and closed.
