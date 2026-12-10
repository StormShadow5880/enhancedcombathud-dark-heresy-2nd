# Argon - Combat HUD (DARK-HERESY-2ND)

Adapter module for [Argon - Combat HUD](https://foundryvtt.com/packages/enhancedcombathud) and the Foundry system `dark-heresy-2nd` (Dark Maledictum). Argon Core looks for a module with exactly this id (`enhancedcombathud-dark-heresy-2nd`).

Shows a portrait (Wounds, Fate, Fatigue), a drawer with characteristics and skills, and panels for drawn weapons, psychic powers and reactions (Dodge/Parry). Clicks call the existing roll methods of the actor; Argon's own action counters are not used.

## Install
Copy this folder to `Data/modules/enhancedcombathud-dark-heresy-2nd`, enable it together with Argon Core.

## Status
`npm test` checks the data selection (`scripts/argon-view.mjs`). The Argon classes in `scripts/main.mjs` are **not verified** in Foundry; the console shows `Dark Heresy 2e | Argon {…}` with the classes of the installed Argon version (diagnostics, to be removed).
