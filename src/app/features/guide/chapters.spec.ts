import { inventoryAnswers } from './chapters';

describe('the guide\'s Inventory answers', () => {
  it('reads the remembered answers by field key, list entries in order', () => {
    const answers = inventoryAnswers([
      { facetGuid: 'f1', label: 'Moderatorin', values: { 'moderator[0]': 'm1' } },
      { facetGuid: 'f2', label: 'Teilnehmende', values: { 'participants[0]': 'p1', 'participants[1]': 'p2' } },
      { facetGuid: 'f3', label: 'Angebot', values: { brief: '' } },
    ]);
    expect(answers).toEqual({ moderator: ['m1'], participants: ['p1', 'p2'] });
  });
});
