# Fitting Room

An unofficial, phone-first way to try on Team Fortress 2 weapons and cosmetics in 3D.

The interface and 3D viewer here are written from scratch. Item data, icons, models and textures load at runtime from [loadout.tf](https://loadout.tf) by [Baldurstod](https://github.com/baldurstod), which also offers unusual effects, taunts and more. Please [support its creator](https://patreon.com/loadout).

Prices load live from [PriceDB](https://pricedb.io), which follows backpack.tf listings.

Not affiliated with loadout.tf, PriceDB, backpack.tf or Valve. Team Fortress 2 and its artwork belong to Valve Corporation.

## Updating after a TF2 update

```
curl -o items_english.json https://tf2content.loadout.tf/generated/items/items_english.json
python3 build-items.py items_english.json > items.json
curl -O https://tf2content.loadout.tf/generated/warpaint_definitions.json
curl -O https://tf2content.loadout.tf/generated/warpaint_pictures.json
curl -O https://tf2content.loadout.tf/generated/items/tf_proto_obj_defs_english.json
python3 build-paints.py warpaint_definitions.json tf_proto_obj_defs_english.json items_english.json warpaint_pictures.json
```

`poses.json` indexes the idle poses inside each class's animation file. If characters stop posing, download the nine `models/player/<class>_animations.mdl` files into a folder and run `python3 build-poses.py FOLDER > poses.json`.
