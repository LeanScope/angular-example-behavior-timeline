import { filterRepositories } from './repository-combobox';

const REPOS = [
  { id: '2449', name: 'LeanScope Mindline Stadtwerke' },
  { id: '1557', name: 'Mindline Media' },
  { id: '24', name: 'WuestenrotWuerttembergische / UX-Services-Spec' },
  { id: '145', name: 'Archiv' },
];

describe('filterRepositories', () => {
  it('lists every repository by name without a query', () => {
    expect(filterRepositories(REPOS, ' ').map((r) => r.id)).toEqual(['145', '2449', '1557', '24']);
  });

  it('finds by id, exact id first, with or without #', () => {
    expect(filterRepositories(REPOS, '24').map((r) => r.id)).toEqual(['24', '2449']);
    expect(filterRepositories(REPOS, '#2449').map((r) => r.id)).toEqual(['2449']);
  });

  it('finds by name, a name that starts with the text first', () => {
    expect(filterRepositories(REPOS, 'mindline').map((r) => r.id)).toEqual(['1557', '2449']);
    expect(filterRepositories(REPOS, 'nothing')).toEqual([]);
  });
});
