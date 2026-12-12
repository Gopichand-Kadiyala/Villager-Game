import test from "node:test";
import assert from "node:assert/strict";

import {
    generateVillagers,
    getActiveVillagers,
    eliminateVillager
} from "./src/gameLogic/villagers.js";

import { getAvailableTraits } from "./src/gameLogic/traits.js";

const traits = getAvailableTraits();
const N = traits.length;

// ================================================
// GENERATION
// ================================================

test("generates the requested number of villagers", () => {
    for (const count of [1, 10, 35, 40, 100]) {
        assert.equal(generateVillagers(count, { seed: 1 }).length, count);
    }
});

test("every villager has a valid shape", () => {
    for (const v of generateVillagers(50, { seed: 2 })) {
        assert.match(v.id, /^villager-\d{3}$/);
        assert.ok(traits.includes(v.trait));
        assert.equal(v.isEliminated, false);
    }
});

test("villager IDs are unique", () => {
    const villagers = generateVillagers(100, { seed: 3 });
    assert.equal(new Set(villagers.map(v => v.id)).size, 100);
});

test("every full group of traits uses each trait exactly once", () => {
    const count = Math.min(100, N * 2);
    const villagers = generateVillagers(count, { seed: 7 });

    for (let k = 0; k < Math.floor(count / N); k++) {
        const group = villagers.slice(k * N, (k + 1) * N).map(v => v.trait);
        assert.equal(new Set(group).size, N, `group ${k} repeats a trait`);
    }
});

test("traits are reused after the pool is used up", () => {
    const villagers = generateVillagers(N + 5, { seed: 4 });
    const extra = villagers.slice(N).map(v => v.trait);

    assert.equal(extra.length, 5);
    assert.equal(new Set(extra).size, 5);
    assert.ok(extra.every(t => traits.includes(t)));
});

test("the same trait never appears twice in a row", () => {
    if (N < 2) return;

    for (let seed = 1; seed <= 20; seed++) {
        const villagers = generateVillagers(100, { seed });

        for (let i = 1; i < villagers.length; i++) {
            assert.notEqual(
                villagers[i].trait,
                villagers[i - 1].trait,
                `seed ${seed}, position ${i}`
            );
        }
    }
});

// ================================================
// SEED
// ================================================

test("the same seed gives the same town", () => {
    assert.deepEqual(
        generateVillagers(30, { seed: 42 }),
        generateVillagers(30, { seed: 42 })
    );
});

test("different seeds give different towns", () => {
    assert.notDeepEqual(
        generateVillagers(30, { seed: 1 }),
        generateVillagers(30, { seed: 2 })
    );
});

test("rejects a seed that is not an integer", () => {
    assert.throws(() => generateVillagers(5, { seed: 1.5 }), TypeError);
    assert.throws(() => generateVillagers(5, { seed: "1" }), TypeError);
});

// ================================================
// INVALID COUNTS
// ================================================

test("rejects counts outside 1 to 100", () => {
    for (const count of [0, 101, -3]) {
        assert.throws(() => generateVillagers(count), RangeError);
    }
});

test("rejects counts that are not integers", () => {
    for (const count of [5.5, NaN, "5", null, undefined]) {
        assert.throws(() => generateVillagers(count), TypeError);
    }
});

// ================================================
// ELIMINATION
// ================================================

test("eliminates one villager and leaves the rest alone", () => {
    const villagers = generateVillagers(10, { seed: 5 });
    const snapshot = structuredClone(villagers);
    const after = eliminateVillager(villagers, "villager-001");

    assert.equal(after.find(v => v.id === "villager-001").isEliminated, true);
    assert.ok(
        after.filter(v => v.id !== "villager-001").every(v => !v.isEliminated)
    );
    assert.equal(after.length, villagers.length);
    assert.deepEqual(villagers, snapshot);
    assert.notEqual(after, villagers);
});

test("getActiveVillagers skips eliminated villagers", () => {
    const villagers = generateVillagers(10, { seed: 5 });
    const after = eliminateVillager(villagers, "villager-001");

    assert.equal(getActiveVillagers(villagers).length, 10);
    assert.equal(getActiveVillagers(after).length, 9);
});

test("rejects an unknown villager ID", () => {
    const villagers = generateVillagers(10, { seed: 5 });

    assert.throws(
        () => eliminateVillager(villagers, "villager-999"),
        /Villager not found/
    );
});

test("rejects eliminating the same villager twice", () => {
    const villagers = generateVillagers(10, { seed: 5 });
    const after = eliminateVillager(villagers, "villager-001");

    assert.throws(
        () => eliminateVillager(after, "villager-001"),
        /already eliminated/
    );
});

test("rejects empty or non-string villager IDs", () => {
    const villagers = generateVillagers(10, { seed: 5 });

    for (const id of ["", 123, null, undefined]) {
        assert.throws(() => eliminateVillager(villagers, id), TypeError);
    }
});

// ================================================
// VALIDATION
// ================================================

test("rejects input that is not an array", () => {
    assert.throws(() => getActiveVillagers("nope"), TypeError);
    assert.throws(() => getActiveVillagers(null), TypeError);
});

test("rejects invalid villager objects", () => {
    const good = generateVillagers(1, { seed: 6 })[0];

    assert.throws(() => getActiveVillagers([null]), /Invalid villager object/);
    assert.throws(
        () => getActiveVillagers([{ id: "villager-001", trait: good.trait }]),
        /Invalid villager object/
    );
    assert.throws(
        () => getActiveVillagers([{ ...good, trait: "notARealTrait" }]),
        /Invalid villager object/
    );
});