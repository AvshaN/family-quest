# Aura's Meshy models

Every model made in Meshy for the app is kept here, on a branch of its own, as the sounds are on `sounds`.
Not merged into `main`: the app never loads a model. It shows pictures drawn from them (`art/`).

Why (2026-12-07): the creatures' own models, rigged and animated, were made through Meshy's API from cloud
sessions, and the API no longer finds them, and his Meshy website never listed them. With them gone, a new thing
for the creatures to wear could not be drawn as the others were (`tools/spin/wear.py`), and `tools/spin/follow.py`
was written to follow a thing they already wear in the app's sheets. Keep every new model here from now on, so
that this does not happen again.

## streak/ (2026-12-07): the sisters' streak, its fourth week

The choice of the fourth week in a row in which every sister played five days: three things for a creature to
wear, given only by the streak (`PET_WEAR` in app.js, `tier: 3`, `fire: 1`). Each is a picture (text-to-image,
`nano-banana-pro`, 9 credits) made into a textured model (image-to-3d, 30 credits): 117 credits.

| Thing | Picture | Model | Its sheets in the app | Followed in follow.py |
|---|---|---|---|---|
| `firecap.glb`, a black cap with a flame | 01a250fc-252c-74e0-9dbd-c50557f76dc1 | 01a250fd-5b83-76d6-8779-80218d803929 | `art/pet/<kind>/firecap/` | the wool hat (`beanie`) |
| `fireshades.glb`, flame sunglasses | 01a250fc-25c7-72cd-abe6-a5ee721f0383 | 01a250fd-5bca-7216-b922-d15ac90eec0f | `art/pet/<kind>/fireshades/` | the glasses (`glasses`) |
| `torch.glb`, a hand torch | 01a250fc-2560-739d-a3df-d2fec62bc7d8 | 01a250fd-5b64-757a-8af8-1af0a366fcbd | `art/pet/<kind>/torch/` | the yellow wand (`wandy`) |

The `.png` beside each is the picture its model was made from.

To draw one again (from main's checkout, with three.js where spin.js says): the model from every side, 36 views
named by follow.py's key for it (`cap`, `shades`, `torch`), then its sheets for every creature and motion:

    node tools/spin/spin.js firecap.glb VIEWS/cap --n=36 --size=512 --tilt=6
    python3 tools/spin/follow.py draw cap VIEWS all

## streak8/ (2026-12-08): the sisters' streak, its eighth week

The choice of the eighth week in a row: five things, of which three are Meshy models (`PET_WEAR`, `tier: 4`,
`fire: 1`). The other two, a mantle of fire and a comet's tail, are drawn by the app itself and have no model.
A picture each (text-to-image, `nano-banana-pro`, 9 credits) and a textured model from it (image-to-3d, 30
credits): 117 credits.

| Thing | Picture | Model | In the app | Made by |
|---|---|---|---|---|
| `wings.glb`, wings of flame | 01a25543-077a-77b2-aa2e-d7988f6859f7 | 01a25543-84b8-7641-a2ad-d131e416a906 | `art/pet/<kind>/firewings/` (layers, as every thing worn) | `tools/spin/follow.py`, key `wings`: they follow the wings |
| `hover.glb`, a hoverboard | 01a25543-07c0-7217-bf37-85302929f675 | 01a25543-8556-7390-be77-475e8445b539 | `art/ride/hover.webp` | `tools/spin/rides.py` |
| `scooter.glb`, a scooter | 01a25543-0768-70a6-85c4-06b3856d77e1 | 01a25543-8560-73c0-802d-9c429a548c13 | `art/ride/scooter-fore.webp`, `scooter-aft.webp` | `tools/spin/rides.py` |

The `.png` beside each is the picture its model was made from. Meshy bakes a glowing orange as a pale cream:
rides.py turns it back to fire (`fire()`); the wings came out in their colours.

To draw them again (from main's checkout, three.js where the tools say, `THREE_DIR`):

    node tools/spin/spin.js wings.glb VIEWS/wings --n=36 --size=512 --tilt=6
    python3 tools/spin/follow.py draw wings VIEWS all        # two jobs at most: FOLLOW_HOLD, then `boxes`
    python3 tools/spin/rides.py DIR_WITH_hover.glb_AND_scooter.glb     # the pictures, and PET_RIDE in app.js
    python3 tools/spin/rides.py DIR look OUT.jpg             # each creature on the board and on the scooter

