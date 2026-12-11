/**
 * Adapter for "Argon - Combat HUD" (Enhanced Combat HUD) for the system dark-heresy-2nd. Module id: enhancedcombathud-dark-heresy-2nd.
 * Every click calls the existing methods of the actor (rollCharacteristic, rollSkill, rollItem); Argon's own action counters are not used.
 * NOT VERIFIED against every Argon version: see README.md.
 */
import {
    REACTION_SKILLS,
    SUPPORTED_ACTOR_TYPES,
    characteristicList,
    portraitStats,
    psychicPowerList,
    skillList,
    weaponList,
} from './argon-view.mjs';

const tr = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/** Interface of the system (game.dh.hud); missing in an older system version */
const hud = () => game.dh?.hud ?? null;

const STAT_COLORS = { wounds: '#c0392b', fate: '#d4a017', fatigue: '#7f8c9b' };
const ASSETS = 'modules/enhancedcombathud-dark-heresy-2nd/assets/icons';
const ICON = {
    psychic: `${ASSETS}/psychic.png`,
    half: `${ASSETS}/half.png`,
    full: `${ASSETS}/full.png`,
    dodge: `${ASSETS}/dodge.png`,
    parry: `${ASSETS}/parry.png`,
};

const MODULE = 'enhancedcombathud-dark-heresy-2nd';
Hooks.once('init', () => {
    game.settings.register(MODULE, 'ownLook', {
        name: 'DH2ARGON.Settings.OwnLook.Name',
        hint: 'DH2ARGON.Settings.OwnLook.Hint',
        scope: 'client',
        config: true,
        type: Boolean,
        default: false,
        onChange: (v) => document.body.classList.toggle('dh-own-look', v),
    });
});
Hooks.once('ready', () => document.body.classList.toggle('dh-own-look', game.settings.get(MODULE, 'ownLook')));

export const ARGON_MODULE_ID = 'enhancedcombathud';

Hooks.on('argonInit', (CoreHUD) => {
        if (game.system.id !== 'dark-heresy-2nd') return;
        try {
            defineHud(CoreHUD);
        } catch (e) {
            console.error('Dark Heresy 2e | Argon adapter could not be registered', e);
        }
});

function defineHud(CoreHUD) {
    const ARGON = CoreHUD.ARGON;
    // Diagnostics (to be removed once the HUD is confirmed): which Argon classes does this version offer?
    console.log('Dark Heresy 2e | Argon', {
        version: game.modules.get(ARGON_MODULE_ID)?.version,
        coreHud: Object.keys(CoreHUD),
        argon: Object.keys(ARGON),
        main: Object.keys(ARGON.MAIN ?? {}),
        buttons: Object.keys(ARGON.MAIN?.BUTTONS ?? {}),
        portrait: Object.keys(ARGON.PORTRAIT ?? {}),
        drawer: Object.keys(ARGON.DRAWER ?? {}),
    });

    class DHPortraitPanel extends ARGON.PORTRAIT.PortraitPanel {
        get description() {
            return this.actor?.name ?? '';
        }

        async getStatBlocks() {
            return portraitStats(this.actor?.system).map((s) => [
                { text: tr(`DH2ARGON.Stat.${s.key}`), color: STAT_COLORS[s.key] },
                { text: s.max ? `${s.value} / ${s.max}` : `${s.value}` },
            ]);
        }
    }

    class DHDrawerPanel extends ARGON.DRAWER.DrawerPanel {
        get title() {
            return tr('DH2ARGON.Drawer.Title');
        }

        get categories() {
            const actor = this.actor;
            const row = (label, value, onClick) => [{ label, onClick }, { label: String(value), onClick }];
            return [
                {
                    gridCols: '7fr 2fr',
                    captions: [{ label: tr('DH2ARGON.Drawer.Characteristics') }, { label: '' }],
                    align: ['left', 'right'],
                    rows: characteristicList(actor?.system?.characteristics).map((c) =>
                        row(c.label, c.total, () => actor.rollCharacteristic(c.key)),
                    ),
                },
                {
                    gridCols: '7fr 2fr',
                    captions: [{ label: tr('DH2ARGON.Drawer.Skills') }, { label: '' }],
                    align: ['left', 'right'],
                    rows: skillList(actor?.system?.skills).map((s) =>
                        row(s.label, s.target, () => actor.rollSkill(s.key, s.spec ?? undefined)),
                    ),
                },
            ];
        }
    }

    /** Argon builds the element (and reads `classes`) inside its constructor, before our data exists: add the kind class afterwards */
    const addKind = (button, kind) => button.element?.classList?.add(`dh-btn--${kind}`);

    const Button = ARGON.MAIN.BUTTONS.ActionButton ?? ARGON.MAIN.BUTTONS.ButtonPanelButton;

    /** One button that runs `run()` when clicked */
    class DHButton extends Button {
        constructor({ label, icon, run, kind = 'action' }) {
            super();
            this._dh = { label, icon, run, kind };
            addKind(this, kind);
        }
        // own classes for the look (styles/argon.css); the Argon classes stay
        get classes() {
            return [...(super.classes ?? []), 'dh-btn', ...(this._dh?.kind ? [`dh-btn--${this._dh.kind}`] : [])];
        }
        get label() {
            return this._dh?.label;
        }
        get icon() {
            return this._dh?.icon;
        }
        async _onLeftClick() {
            await this._dh.run();
        }
    }

    /**
     * Submenu tile: one tile that opens a panel with many buttons (psychic powers, the long list of combat actions). Built after the sources of
     * Argon's ButtonPanelButton (`_getPanel()`, no `getPanel()`) and ButtonPanel (constructor `{ buttons, id }`). Without those classes the
     * buttons are shown flat (submenuOrFlat).
     */
    const ButtonPanel = ARGON.MAIN.BUTTON_PANELS?.ButtonPanel;
    const PanelButton = ARGON.MAIN.BUTTONS?.ButtonPanelButton;
    const canSubmenu = !!(ButtonPanel && PanelButton);
    let SubmenuTile = null;
    if (canSubmenu) {
        class DHSubmenu extends ButtonPanel {
            get classes() {
                return [...(super.classes ?? []), 'dh-submenu'];
            }
        }
        SubmenuTile = class DHSubmenuTile extends PanelButton {
            constructor({ label, icon, kind, entries }) {
                super();
                this._dh = { label, icon, kind, entries };
                addKind(this, kind);
            }
            get classes() {
                return [...(super.classes ?? []), 'dh-btn', 'dh-btn--menu', ...(this._dh?.kind ? [`dh-btn--${this._dh.kind}`] : [])];
            }
            get label() {
                return this._dh?.label;
            }
            get icon() {
                return this._dh?.icon;
            }
            async _getPanel() {
                const { entries, kind } = this._dh;
                return new DHSubmenu({ buttons: entries.map((e) => new DHButton({ ...e, kind })) });
            }
        };
    }

    /** entries: [{ label, icon, run }]. One tile with a submenu, or (without Argon's button panels) the buttons side by side */
    const submenuOrFlat = ({ label, icon, kind, entries }) =>
        canSubmenu ? [new SubmenuTile({ label, icon, kind, entries })] : entries.map((e) => new DHButton({ ...e, kind }));

    const itemButtons = (actor, list, kind) => list.map((i) => new DHButton({ label: i.name, icon: i.img, kind, run: () => actor.rollItem(i.id) }));

    /**
     * Argon looks up the template of a panel by the name of its direct parent class, so every panel must extend ARGON.MAIN.ActionPanel
     * itself (an intermediate class "DHPanel" made Argon look for DHPanel.hbs). The shared parts are copied onto the prototypes instead.
     * No Argon action counters: the action account of the system does the counting.
     */
    const noCounters = {
        get maxActions() {
            return null;
        },
        get currentActions() {
            return null;
        },
        // Argon calls these on every actor update / new round / weapon set change; without counters there is nothing to update
        updateActionUse() {},
        async _onNewRound() {},
        async _onSetChange() {},
    };
    const withoutCounters = (cls) => Object.defineProperties(cls.prototype, Object.getOwnPropertyDescriptors(noCounters)) && cls;
    // own class on the panel for the look (styles/argon.css)
    // `isEmpty(actor)`: the panel gets the class dh-empty and is hidden by the stylesheet (a character without psychic powers shows no such panel)
    const withPanelClass = (cls, isEmpty = () => false, extra = null, ownCounters = false) => {
        Object.defineProperty(cls.prototype, 'classes', {
            configurable: true,
            get() {
                const base = Reflect.get(Object.getPrototypeOf(cls.prototype), 'classes', this) ?? ['actions-container'];
                return [...base, 'dh-panel', ...(extra ? [extra] : []), ...(this.actor && isEmpty(this.actor) ? ['dh-empty'] : [])];
            },
        });
        return ownCounters ? cls : withoutCounters(cls);
    };

    /** Weapon sets of Argon are not used (the weapon panel lists the drawn weapons); the base class needs these methods */
    class DHWeaponSets extends ARGON.WeaponSets {
        async getDefaultSets() {
            return { 1: { primary: null, secondary: null }, 2: { primary: null, secondary: null }, 3: { primary: null, secondary: null } };
        }
        async _onSetChange() {}
    }

    class DHWeaponPanel extends ARGON.MAIN.ActionPanel {
        get label() {
            return tr('DH2ARGON.Panel.Weapons');
        }
        async _getButtons() {
            console.log('Dark Heresy 2e | Argon weapon panel buttons', weaponList(this.actor.items).length);
            return itemButtons(this.actor, weaponList(this.actor.items), 'weapon');
        }
    }

    class DHPsychicPanel extends ARGON.MAIN.ActionPanel {
        get label() {
            return tr('DH2ARGON.Panel.Psychic');
        }
        async _getButtons() {
            const actor = this.actor;
            const entries = psychicPowerList(actor.items).map((p) => ({ label: p.name, icon: p.img || ICON.psychic, run: () => actor.rollItem(p.id) }));
            return entries.length ? submenuOrFlat({ label: tr('DH2ARGON.Panel.Psychic'), icon: ICON.psychic, kind: 'psychic', entries }) : [];
        }
    }

    class DHReactionPanel extends ARGON.MAIN.ActionPanel {
        // Argon's pips: Reactions of this round (1 outside of a combat)
        get maxActions() {
            const r = hud()?.account(this.actor)?.reaction;
            return r?.inCombat ? Math.max(1, r.total) : 1;
        }
        get currentActions() {
            const r = hud()?.account(this.actor)?.reaction;
            return r?.inCombat ? r.left : 1;
        }
        get label() {
            const base = tr('DH2ARGON.Panel.Reactions');
            const r = hud()?.account(this.actor)?.reaction;
            return r?.inCombat ? `${base} (${r.left}/${r.total})` : base;
        }
        async _getButtons() {
            const actor = this.actor;
            return REACTION_SKILLS.filter((k) => actor.system?.skills?.[k]).map(
                (k) => new DHButton({ label: actor.system.skills[k].label, icon: ICON[k] ?? ICON.dodge, kind: 'reaction', run: () => actor.rollSkill(k) }),
            );
        }
    }

    /**
     * Combat actions: the buttons take the action from the action account of the system (game.dh.hud). With submenus: ONE panel with the
     * tiles "Half Actions" and "Full Actions"; without: one flat panel per kind.
     */
    const SHOWN_ACTIONS = ['Defensive Stance'];
    const actionEntries = (actor, kind) => {
        const list = hud()?.actions()?.[kind] ?? [];
        // with the aim state of the system (hud API 2) "Aim" becomes Aim +10 (half) / +20 (full); the plain variable entry goes away
        // Gabor's list: only the actions that change a state, value or equipment stay; the others (attacks run through the weapon tiles) are hidden
        const aim = hud()?.aim ? list.filter((a) => SHOWN_ACTIONS.includes(a.name)) : list;
        const entries = aim.map((a) => ({ label: a.name, icon: ICON[kind], run: () => hud().takeAction(actor, a.name) }));
        if (hud()?.aim) entries.push({ label: tr(`DH2ARGON.Handling.Aim${kind === 'half' ? 10 : 20}`), icon: ICON[kind], run: () => hud().aim(actor, kind) });
        return entries.sort((a, b) => a.label.localeCompare(b.label));
    };
    /** Weapon handling, posture and Fate (hud API 2; each entry books its action in the action account of the system) */
    const handlingEntries = (actor) => {
        const api = hud();
        if (!api?.weapons) return [];
        const entries = [];
        for (const w of api.weapons(actor)) {
            if (w.canReload) entries.push({ label: tr('DH2ARGON.Handling.Reload', { name: w.name }), icon: ICON.half, run: () => api.reload(actor, w.id) });
            if (w.jammed) entries.push({ label: tr('DH2ARGON.Handling.ClearJam', { name: w.name }), icon: ICON.full, run: () => api.clearJam(actor, w.id) });
            const label = tr(w.equipped ? 'DH2ARGON.Handling.Holster' : 'DH2ARGON.Handling.Draw', { name: w.name });
            entries.push({ label, icon: ICON.half, run: () => api.toggleWeapon(actor, w.id) });
        }
        const prone = api.isProne(actor);
        entries.push({ label: tr(prone ? 'DH2ARGON.Handling.Stand' : 'DH2ARGON.Handling.Prone'), icon: ICON.half, run: () => api.setProne(actor, !prone) });
        if (api.firstAid) entries.push({ label: tr('DH2ARGON.Handling.FirstAid'), icon: 'icons/svg/regen.svg', run: () => api.firstAid(actor) });
        entries.push({ label: tr('DH2ARGON.Handling.Fate'), icon: ICON.full, run: () => api.spendFate(actor) });
        return entries;
    };
    const accountText = (actor) => {
        const a = hud()?.account(actor);
        return a?.enabled && a.active ? a.text : '';
    };

    class DHActionsPanel extends ARGON.MAIN.ActionPanel {
        // Argon's pips: the Half Actions of the turn (2 outside of the own turn)
        get maxActions() {
            return hud()?.account(this.actor)?.size ?? 2;
        }
        get currentActions() {
            const a = hud()?.account(this.actor);
            return a?.enabled && a.active ? Math.max(0, a.remaining) : this.maxActions;
        }
        get label() {
            const base = tr('DH2ARGON.Panel.Actions');
            const t = accountText(this.actor);
            return t ? `${base} · ${t}` : base;
        }
        async _getButtons() {
            return ['half', 'full'].flatMap((kind) =>
                submenuOrFlat({ label: tr(`DH2ARGON.Panel.${kind === 'half' ? 'Half' : 'Full'}`), icon: ICON[kind], kind, entries: actionEntries(this.actor, kind) }),
            );
        }
    }

    class DHHandlingPanel extends ARGON.MAIN.ActionPanel {
        get label() {
            return tr('DH2ARGON.Panel.Handling');
        }
        async _getButtons() {
            const entries = handlingEntries(this.actor);
            return entries.length ? submenuOrFlat({ label: tr('DH2ARGON.Panel.Handling'), icon: ICON.half, kind: 'handling', entries }) : [];
        }
    }

    /** Fixed "Next Turn" button at the far right: ends the turn of the character whose turn it is (the GM may end any turn) */
    class DHEndTurnPanel extends ARGON.MAIN.ActionPanel {
        get label() {
            return tr('DH2ARGON.Panel.EndTurn');
        }
        async _getButtons() {
            const actor = this.actor;
            return [
                new DHButton({
                    label: tr('DH2ARGON.EndTurn.Button'),
                    icon: 'icons/svg/clockwork.svg',
                    kind: 'endturn',
                    run: async () => {
                        const combat = game.combat;
                        if (!combat?.started) return ui.notifications.info(tr('DH2ARGON.EndTurn.NoCombat'));
                        if (combat.combatant?.actor?.id !== actor.id && !game.user.isGM) return ui.notifications.info(tr('DH2ARGON.EndTurn.NotYourTurn'));
                        await hud()?.announce?.(actor, 'endTurn');
                        await combat.nextTurn();
                    },
                }),
            ];
        }
    }

    const flatActionPanel = (kind) => {
        class DHFlatActionsPanel extends ARGON.MAIN.ActionPanel {
            get label() {
                const base = tr(`DH2ARGON.Panel.${kind === 'half' ? 'Half' : 'Full'}`);
                const t = kind === 'half' ? accountText(this.actor) : '';
                return t ? `${base} · ${t}` : base;
            }
            async _getButtons() {
                return actionEntries(this.actor, kind).map((e) => new DHButton({ ...e, kind }));
            }
        }
        return withPanelClass(DHFlatActionsPanel);
    };

    /** Movement bar: the full move in metres, shown in grid squares */
    let MovementHud = null;
    if (ARGON.MovementHud) {
        MovementHud = class DHMovementHud extends ARGON.MovementHud {
            get movementMax() {
                const m = hud()?.movement(this.actor);
                const unit = canvas.scene?.dimensions?.distance || 1;
                return m ? Math.floor(m.full / unit) : 0;
            }
        };
    }

    // the action account and the Reactions live in flags of the combatant: redraw the HUD when they change
    const refresh = foundry.utils.debounce(() => ui.ARGON?.refresh?.(), 150);
    Hooks.on('updateCombatant', refresh);
    Hooks.on('updateCombat', refresh);
    for (const h of ['updateItem', 'createActiveEffect', 'deleteActiveEffect']) Hooks.on(h, refresh);

    CoreHUD.defineSupportedActorTypes(SUPPORTED_ACTOR_TYPES);
    CoreHUD.definePortraitPanel(DHPortraitPanel);
    CoreHUD.defineDrawerPanel(DHDrawerPanel);
    const panels = [
        withPanelClass(DHWeaponPanel, (a) => !weaponList(a.items).length),
        withPanelClass(DHPsychicPanel, (a) => !psychicPowerList(a.items).length),
        withPanelClass(DHReactionPanel, () => false, null, true),
    ];
    if (hud()) panels.splice(2, 0, ...(canSubmenu ? [withPanelClass(DHActionsPanel, () => false, 'dh-panel--actions', true)] : [flatActionPanel('half'), flatActionPanel('full')]));
    if (hud()?.weapons) panels.push(withPanelClass(DHHandlingPanel, (a) => !handlingEntries(a).length));
    panels.push(withPanelClass(DHEndTurnPanel, () => false, 'dh-panel--endturn'));
    CoreHUD.defineMainPanels(panels);
    CoreHUD.defineMovementHud(hud() ? MovementHud : null);
    CoreHUD.defineWeaponSets(DHWeaponSets);
}
