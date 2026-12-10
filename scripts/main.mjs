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
                { text: tr(`DH2ARGON.Stat.${s.key}`) },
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
        constructor({ label, icon, run }) {
            super();
            this._dh = { label, icon, run };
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

    const itemButtons = (actor, list) => list.map((i) => new DHButton({ label: i.name, icon: i.img, run: () => actor.rollItem(i.id) }));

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
            return itemButtons(this.actor, weaponList(this.actor.items));
        }
    }

    class DHPsychicPanel extends ARGON.MAIN.ActionPanel {
        get label() {
            return tr('DH2ARGON.Panel.Psychic');
        }
        async _getButtons() {
            return itemButtons(this.actor, psychicPowerList(this.actor.items));
        }
    }

    class DHReactionPanel extends ARGON.MAIN.ActionPanel {
        get label() {
            return tr('DH2ARGON.Panel.Reactions');
        }
        async _getButtons() {
            const actor = this.actor;
            return REACTION_SKILLS.filter((k) => actor.system?.skills?.[k]).map(
                (k) => new DHButton({ label: actor.system.skills[k].label, icon: 'icons/svg/shield.svg', run: () => actor.rollSkill(k) }),
            );
        }
    }

    CoreHUD.defineSupportedActorTypes(SUPPORTED_ACTOR_TYPES);
    CoreHUD.definePortraitPanel(DHPortraitPanel);
    CoreHUD.defineDrawerPanel(DHDrawerPanel);
    CoreHUD.defineMainPanels([withoutCounters(DHWeaponPanel), withoutCounters(DHPsychicPanel), withoutCounters(DHReactionPanel)]);
    CoreHUD.defineMovementHud(null);
    CoreHUD.defineWeaponSets(DHWeaponSets);
}
