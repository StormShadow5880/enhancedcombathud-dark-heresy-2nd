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

const tr = (key) => game.i18n.localize(key);

/** Interface of the system (game.dh.hud); missing in an older system version */
const hud = () => game.dh?.hud ?? null;

const STAT_COLORS = { wounds: '#c0392b', fate: '#d4a017', fatigue: '#7f8c9b' };
const ICON = { psychic: 'icons/svg/lightning.svg', half: 'icons/svg/upgrade.svg', full: 'icons/svg/combat.svg', reaction: 'icons/svg/shield.svg' };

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

    const Button = ARGON.MAIN.BUTTONS.ActionButton ?? ARGON.MAIN.BUTTONS.ButtonPanelButton;

    /** One button that runs `run()` when clicked */
    class DHButton extends Button {
        constructor({ label, icon, run, kind = 'action' }) {
            super();
            this._dh = { label, icon, run, kind };
        }
        // own classes for the look (styles/argon.css); the Argon classes stay
        get classes() {
            return [...(super.classes ?? []), 'dh-btn', `dh-btn--${this._dh.kind}`];
        }
        get label() {
            return this._dh.label;
        }
        get icon() {
            return this._dh.icon;
        }
        async _onLeftClick() {
            await this._dh.run();
        }
    }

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
    const withPanelClass = (cls) => {
        Object.defineProperty(cls.prototype, 'classes', {
            configurable: true,
            get() {
                return [...(Reflect.get(Object.getPrototypeOf(cls.prototype), 'classes', this) ?? ['actions-container']), 'dh-panel'];
            },
        });
        return withoutCounters(cls);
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
            return itemButtons(this.actor, psychicPowerList(this.actor.items).map((p) => ({ ...p, img: ICON.psychic })), 'psychic');
        }
    }

    class DHReactionPanel extends ARGON.MAIN.ActionPanel {
        get label() {
            const base = tr('DH2ARGON.Panel.Reactions');
            const r = hud()?.account(this.actor)?.reaction;
            return r?.inCombat ? `${base} (${r.left}/${r.total})` : base;
        }
        async _getButtons() {
            const actor = this.actor;
            return REACTION_SKILLS.filter((k) => actor.system?.skills?.[k]).map(
                (k) => new DHButton({ label: actor.system.skills[k].label, icon: ICON.reaction, kind: 'reaction', run: () => actor.rollSkill(k) }),
            );
        }
    }

    /** One panel per kind of action: the buttons take the action from the action account of the system (game.dh.hud) */
    const actionPanel = (kind) => {
        class DHActionsPanel extends ARGON.MAIN.ActionPanel {
            get label() {
                const base = tr(`DH2ARGON.Panel.${kind === 'half' ? 'Half' : 'Full'}`);
                const a = kind === 'half' ? hud()?.account(this.actor) : null;
                return a?.enabled && a.active ? `${base} · ${a.text}` : base;
            }
            async _getButtons() {
                const list = hud()?.actions()?.[kind] ?? [];
                return list.map((a) => new DHButton({ label: a.name, icon: ICON[kind], kind, run: () => hud().takeAction(this.actor, a.name) }));
            }
        }
        return withPanelClass(DHActionsPanel);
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

    CoreHUD.defineSupportedActorTypes(SUPPORTED_ACTOR_TYPES);
    CoreHUD.definePortraitPanel(DHPortraitPanel);
    CoreHUD.defineDrawerPanel(DHDrawerPanel);
    const panels = [withPanelClass(DHWeaponPanel), withPanelClass(DHPsychicPanel), withPanelClass(DHReactionPanel)];
    if (hud()) panels.splice(2, 0, actionPanel('half'), actionPanel('full'));
    CoreHUD.defineMainPanels(panels);
    CoreHUD.defineMovementHud(hud() ? MovementHud : null);
    CoreHUD.defineWeaponSets(DHWeaponSets);
}
