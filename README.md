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
