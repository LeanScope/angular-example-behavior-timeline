import type { Step } from '../../leanscope/agent-server.types';
import { askedKeys } from './author-mode';

const asked = (keys: string[]): Step =>
  ({
    questions: JSON.stringify({ type: 'tool_input_schema', schema: { properties: Object.fromEntries(keys.map((k) => [k, {}])) } }),
  }) as Step;

describe('askedKeys', () => {
  it('lists the field keys the steps asked for, once each, in order', () => {
    expect(askedKeys([asked(['brief']), { questions: null } as Step, asked(['moderator', 'brief']), asked(['participants'])])).toEqual([
      'brief',
      'moderator',
      'participants',
    ]);
  });
});
