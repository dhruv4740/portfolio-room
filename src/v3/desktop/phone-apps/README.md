# Phone app presentation

The phone stage is a browser presentation of the portfolio projects' Android
workflows. It keeps the original product names, screen hierarchy, copy, color
tokens, and interaction paths while using local React components so the
portfolio can run without an Android runtime or a backend.

- **FocusLock** follows the source Android layout, strings, and colors from the
  `focuslock` project. The header labels it as a browser demo. Its numbers come from
  `focusLockData.js`; pairing and partner approval are simulated.
- **Expense Tracker** follows the React Native screens. Rows are invented from
  a fixed seed relative to today, every total is computed from them, and the
  payment-text button runs a cut-down port of the app's parsing rules (`expenseData.js`).
- **BasketProof** re-creates the current Android app's screens by eye on
  invented sample data. If a store's fee is not known, it shows no total.
- **Blackout** follows the Kotlin app's setup screen, cover, peek, call notice
  and widget. The video app and Quick Settings shade are simulated.

These reconstructions do not auto-sync when the original projects change.
Future source updates require an intentional parity pass or a generated build;
the portfolio currently ships the reviewed snapshot in this folder.
