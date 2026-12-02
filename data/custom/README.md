# Homebrew data

Create the files you need in this directory. Use `weapons.json`, `armor.json`, `class-features.json`, `magic-items.json`, `weapon-properties.json`, or `weapon-masteries.json`. Each file contains an array of records that follows the same schema as its counterpart in `data/srd52/`.

Set `"source": "homebrew"` on every record. You can reference SRD property and mastery IDs from a homebrew weapon. Choose a new ID for each homebrew record of the same type, including when you base an item on an SRD weapon.

For a weapon with a custom ability, add a record with an `id`, `name`, full rules `text`, and `"source": "homebrew"` to `weapon-properties.json`. Add that ID to the homebrew weapon's `properties` array in `weapons.json`. The weapon lists the property by name. Explicitly select `property:<id>` to print its full text on a reference card with a Homebrew footer. For a magical ability that belongs to a single item, use the item's `effect` field to print it on the item card.

For example, save this +1 dagger in `data/custom/magic-items.json` and run `npm run validate` from the repository root.

```json
[
  {
    "id": "moonlight-dagger",
    "name": "Moonlight Dagger +1",
    "type": "weapon",
    "rarity": "uncommon",
    "attunement": false,
    "base": "weapon:dagger",
    "bonus": 1,
    "charges": { "max": 3, "recharge": "Regains all expended charges at dawn." },
    "effect": "While holding this dagger, you can expend 1 charge to shed dim light in a 10-foot radius for 10 minutes.",
    "source": "homebrew"
  }
]
```
