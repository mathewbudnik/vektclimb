import { describe, expect, it } from 'vitest';
import { ApiError } from '../session';
import * as c from './listsCopy';

const err = (status: number, code: string, extra: Record<string, unknown> = {}) => Object.assign(new ApiError(status, code), extra);

describe('wall section lines', () => {
  it('counts problems and sends, with the singular', () => {
    expect(c.problemsLine(3, 1)).toBe('3 problems · 1 sent');
    expect(c.problemsLine(1, 0)).toBe('1 problem · 0 sent');
    expect(c.problemsLine(0, 0)).toBe('0 problems · 0 sent');
  });
  it('names a circuit by its colour', () => {
    expect(c.circuitLine('red')).toBe('Red circuit');
    expect(c.circuitLine('white')).toBe('White circuit');
  });
  it('the Benchmarks line adds the current-photo count only when some are on a past photo', () => {
    expect(c.benchLine(4, 2, 0)).toBe('4 problems · 2 sent');
    expect(c.benchLine(4, 2, 1)).toBe('4 problems · 2 sent · 3 on the current photo');
  });
  it('Saved reads Nothing saved yet at 0', () => {
    expect(c.savedLine(0)).toBe('Nothing saved yet');
    expect(c.savedLine(1)).toBe('1 problem');
    expect(c.savedLine(7)).toBe('7 problems');
  });
  it('your lists end with Private or Public', () => {
    expect(c.mineLine(2, 1, false)).toBe('2 problems · 1 sent · Private');
    expect(c.mineLine(1, 0, true)).toBe('1 problem · 0 sent · Public');
  });
  it('has the exact words for the section', () => {
    expect([c.listsTitle, c.newList, c.newGymList, c.newCircuit, c.changeOrder]).toEqual(['Lists', 'New list', 'New gym list', 'New circuit', 'Change order']);
    expect(c.emptyLists).toBe('No lists yet. Save a problem, or add it to a list from its page.');
    expect([c.loadingLists, c.listsLoadError, c.tryAgain]).toEqual(['Loading lists', "Couldn't load lists.", 'Try again']);
  });
  it('has the exact words for the new list form', () => {
    expect([c.listNameLabel, c.descriptionLabel, c.colourLegend, c.makeList, c.cancel]).toEqual(['List name', 'Description (optional)', 'Colour', 'Make list', 'Cancel']);
  });
});

describe('circuit progress and badge', () => {
  it('words the progress and the empty circuit', () => {
    expect(c.circuitProgress(2, 5)).toBe('2 of 5 sent');
    expect(c.circuitProgress(0, 0)).toBe('No problems on this circuit you can see.');
    expect(c.benchmarkWord).toBe('Benchmark');
  });
});

describe('problem page words', () => {
  it('has Save, Saved, Add to list, the staff Benchmark and its status lines', () => {
    expect([c.saveWord, c.savedWord, c.addToList]).toEqual(['Save', 'Saved', 'Add to list']);
    expect(c.benchmarkStatus(true)).toBe('Marked as a benchmark.');
    expect(c.benchmarkStatus(false)).toBe('No longer a benchmark.');
    expect(c.offlineLists).toBe("You're offline. Lists need a connection.");
  });
  it('has the Add to list sheet words', () => {
    expect([c.sheetTitle, c.yourLists, c.gymLists, c.newListName, c.sheetEmpty]).toEqual(['Add to list', 'Your lists', 'Gym lists', 'New list name', 'You have no lists on this wall yet.']);
  });
});

describe('list page words', () => {
  const page = (over: Record<string, unknown>) => ({ kind: 'personal', color: null, own: true, public: false, owner: null, ...over }) as Parameters<typeof c.kindLine>[0];
  it('words the kind line', () => {
    expect(c.kindLine(page({ kind: 'official' }))).toBe('Gym list');
    expect(c.kindLine(page({ kind: 'circuit', color: 'blue' }))).toBe('Blue circuit');
    expect(c.kindLine(page({ kind: 'benchmarks' }))).toBe("Benchmarks · Picked by the gym's setters");
    expect(c.kindLine(page({}))).toBe('Your list · Private');
    expect(c.kindLine(page({ public: true }))).toBe('Your list · Public');
    expect(c.kindLine(page({ own: false, public: true, owner: { id: 'u', name: 'Sam' } }))).toBe('List by Sam');
    expect(c.kindLine(page({ own: false, public: true, owner: null }))).toBe('List by A climber');
    expect(c.kindLine(page({ kind: 'saved' }))).toBeNull();
  });
  it('has the row words and the controls', () => {
    expect([c.pastVersion, c.sentWord, c.hiddenWord, c.openInProblems]).toEqual(['Past version', 'Sent', 'Hidden by the gym', 'Open in the problem list']);
    expect([c.renameWord, c.publicWord, c.shareWord, c.deleteList]).toEqual(['Rename', 'Public', 'Share', 'Delete list']);
    expect(c.removeLabel('Quiet Otter')).toBe('Remove Quiet Otter');
    expect(c.privateNote).toBe('Only you can see this list. Make it public to share it.');
    expect([c.emptyList, c.missingList, c.signInList, c.savedTitle, c.emptySaved]).toEqual(['No problems on this list yet.', "This list isn't available.", 'Sign in to see this list.', 'Saved', 'Nothing saved on this wall yet.']);
    expect([c.backToWall, c.backToMap]).toEqual(['Back to the wall', 'Back to the map']);
    expect([c.loadingList, c.listLoadError, c.reportWord]).toEqual(['Loading the list', "Couldn't load this list.", 'Report this list']);
  });
  it('has the two delete questions', () => {
    expect(c.deleteAsk(false)).toBe("Delete this list? This can't be undone.");
    expect(c.deleteAsk(true)).toBe('Delete the benchmark list? Every problem on it loses its Benchmark mark.');
  });
  it('has the order editor words', () => {
    expect([c.moveUp, c.moveDown, c.saveOrder]).toEqual(['Move up', 'Move down', 'Save order']);
    expect(c.moveLabel('Quiet Otter', -1)).toBe('Move Quiet Otter up');
    expect(c.moveLabel('Quiet Otter', 1)).toBe('Move Quiet Otter down');
    expect(c.movedTo('Quiet Otter', 3)).toBe('Quiet Otter moved to 3.');
    expect(c.benchFirst).toBe('Benchmarks always come first.');
  });
});

describe('listError', () => {
  it('words each code', () => {
    expect(c.listError(err(409, 'lists_full', { max: 50 }))).toBe('You have 50 lists. Delete one first.');
    expect(c.listError(err(409, 'lists_full', { max: 20 }), true)).toBe('This wall has 20 gym lists. Delete one first.');
    expect(c.listError(err(409, 'list_full', { max: 200 }))).toBe('This list has 200 problems. Remove one first.');
    expect(c.listError(err(429, 'rate_limited', { limit: 'list' }))).toBe('Too many changes to lists in the last hour. Try again later.');
    expect(c.listError(err(400, 'name_not_allowed'))).toBe("That name isn't allowed. Change it and try again.");
    expect(c.listError(err(400, 'text_not_allowed'))).toBe("That description isn't allowed. Change it and try again.");
    expect(c.listError(err(409, 'other_wall'))).toBe('This problem is on a different wall.');
    expect(c.listError(err(409, 'order_changed'))).toBe('The list changed while you were ordering it. Here it is again.');
    expect(c.listError(err(409, 'problem_hidden'))).toBe('This problem is hidden by the gym.');
    expect(c.listError(err(409, 'not_published'))).toBe('Publish the problem first.');
    expect(c.listError(err(403, 'suspended'))).toBe("Your account is suspended, so you can't name lists right now.");
  });
  it('falls back to the default, with the count limits when the worker sent none', () => {
    const dflt = "Couldn't save. Check your connection and try again.";
    expect(c.listError(err(409, 'duplicate_id'))).toBe(dflt);
    expect(c.listError(new TypeError('Failed to fetch'))).toBe(dflt);
    expect(c.listError(err(500, 'failed'))).toBe(dflt);
    expect(c.listError(err(409, 'lists_full'))).toBe('You have 50 lists. Delete one first.');
    expect(c.listError(err(409, 'list_full'))).toBe('This list has 200 problems. Remove one first.');
  });
  it('knows when to refetch', () => {
    expect(c.refetchAfter(err(409, 'order_changed'))).toBe(true);
    expect(c.refetchAfter(err(409, 'other'))).toBe(false);
  });
});

describe('filter words', () => {
  it('reads from browseCopy', async () => {
    const b = await import('./browseCopy');
    expect([b.benchRow, b.savedRow, b.inListRow, b.anyList]).toEqual(['Benchmarks only', 'Saved only', 'In a list', 'Any list']);
    expect([b.benchChip, b.savedChip, b.inListChip('Warm-ups')]).toEqual(['Benchmarks', 'Saved', 'In Warm-ups']);
    expect(b.emptyIn).toBe('No problems from this list on the current photo. Open the list to see past versions.');
    expect(b.emptyBench).toBe('No benchmarks on the current photo.');
    expect(b.openList).toBe('Open the list');
  });
});
