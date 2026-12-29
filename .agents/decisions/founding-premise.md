# Founding premise

Mariner is pre-1.0 with public servers in use.
No breaking changes between releases. Preserve supported server
versions, saved addresses, accounts, sessions and viewer preferences. Use
additive changes or a versioned migration that preserves existing data.
The client follows the server contract. Never persist passwords.

Review compatibility against the oldest supported server and existing
install state before release. Review UX for honest feedback: a viewer
should know what happened, what remains available and how to recover.
