import { App } from "obsidian";

import { NoteReviewDeck } from "src/note/note-review-deck";
import { NoteReviewQueue } from "src/note/note-review-queue";
import { NextNoteReviewHandler } from "src/note/next-note-review-handler";
import { SRSettings } from "src/data/settings";

// The ReviewDeckSelectionModal importd by next-note-review-handler pulls in
// FuzzySuggestModal from obsidian, which the standard mock does not provide.
jest.mock("src/ui/obsidian-ui-components/modals/review-deck-selection-modal", () => ({
    ReviewDeckSelectionModal: jest.fn(),
}));

jest.mock("src/lang/helpers", () => ({
    t: jest.fn((key: string) => key),
}));

/** Test subclass that overrides Obsidian-dependent methods to record deck selection. */
class TestNextNoteReviewHandler extends NextNoteReviewHandler {
    public lastDeckKey: string | null = null;

    setLastSelectedReviewDeck(deck: string | null): void {
        (this as any)._lastSelectedReviewDeck = deck;
    }

    override async reviewNextNote(deckKey: string): Promise<void> {
        this.lastDeckKey = deckKey;
    }
}

function makeSettings(overrides?: Partial<SRSettings>): SRSettings {
    return {
        autoNextNote: true,
        openRandomNote: false,
        tagsToReview: ["#review", "#work", "#todo"],
        ...overrides,
    } as SRSettings;
}

function makeQueue(deckKeys: string[]): NoteReviewQueue {
    const queue = new NoteReviewQueue();
    queue.init();
    for (const key of deckKeys) {
        queue.reviewDecks.set(key, new NoteReviewDeck(key));
    }
    return queue;
}

function makeHandler(
    deckKeys: string[],
    settings?: Partial<SRSettings>,
): TestNextNoteReviewHandler {
    return new TestNextNoteReviewHandler(
        {} as unknown as App,
        makeSettings(settings),
        makeQueue(deckKeys),
    );
}

describe("NextNoteReviewHandler.autoReviewNextNote", () => {
    it("uses the reviewed note's single matching deck key when provided", async () => {
        const handler = makeHandler(["#review", "#work", "#todo"]);
        await handler.autoReviewNextNote(["#work"]);
        expect(handler.lastDeckKey).toBe("#work");
    });

    it("uses the first matching deck key when the reviewed note matches multiple tags", async () => {
        const handler = makeHandler(["#review", "#work", "#todo"]);
        handler.setLastSelectedReviewDeck(null);
        await handler.autoReviewNextNote(["#work", "#todo"]);
        expect(handler.lastDeckKey).toBe("#work");
    });

    it("preserves _lastSelectedReviewDeck when it is among the reviewed note's deck keys", async () => {
        const handler = makeHandler(["#review", "#work", "#todo"]);
        // Simulate the user having previously reviewed from #work via the sidebar.
        handler.setLastSelectedReviewDeck("#work");
        await handler.autoReviewNextNote(["#review", "#work"]);
        expect(handler.lastDeckKey).toBe("#work");
    });

    it("overrides _lastSelectedReviewDeck when it is NOT among the reviewed note's deck keys", async () => {
        const handler = makeHandler(["#review", "#work", "#todo"]);
        // Stale sidebar context (reviewed #review earlier), but the current note only has #todo.
        handler.setLastSelectedReviewDeck("#review");
        await handler.autoReviewNextNote(["#todo"]);
        expect(handler.lastDeckKey).toBe("#todo");
    });

    it("falls back to _lastSelectedReviewDeck when reviewedNoteDeckKeys is undefined", async () => {
        const handler = makeHandler(["#review", "#work"]);
        handler.setLastSelectedReviewDeck("#work");
        await handler.autoReviewNextNote(undefined);
        expect(handler.lastDeckKey).toBe("#work");
    });

    it("falls back to _lastSelectedReviewDeck when reviewedNoteDeckKeys is empty", async () => {
        const handler = makeHandler(["#review", "#work"]);
        handler.setLastSelectedReviewDeck("#work");
        await handler.autoReviewNextNote([]);
        expect(handler.lastDeckKey).toBe("#work");
    });

    it("falls back to the first global deck when both reviewedNoteDeckKeys and _lastSelectedReviewDeck are absent", async () => {
        const handler = makeHandler(["#review", "#work"]);
        handler.setLastSelectedReviewDeck(null);
        await handler.autoReviewNextNote(undefined);
        expect(handler.lastDeckKey).toBe("#review");
    });

    it("shows notice when there are no decks at all and no context", async () => {
        const handler = makeHandler([]);
        handler.setLastSelectedReviewDeck(null);
        await handler.autoReviewNextNote(undefined);
        expect(handler.lastDeckKey).toBeNull();
    });

    it("does nothing when autoNextNote is false, regardless of input", async () => {
        const handler = makeHandler(["#review"], { autoNextNote: false });
        handler.setLastSelectedReviewDeck("#review");
        await handler.autoReviewNextNote(["#review"]);
        expect(handler.lastDeckKey).toBeNull();
    });
});
