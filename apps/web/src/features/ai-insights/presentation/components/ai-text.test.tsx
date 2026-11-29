import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AiText, toBlocks } from '@/features/ai-insights/presentation/components/ai-text';

describe('toBlocks', () => {
  it('splits paragraphs on blank lines and groups bullet lines into a list', () => {
    expect(toBlocks('First line.\nSame paragraph.\n\n- one\n* two\n\nLast.')).toEqual([
      { kind: 'p', text: 'First line.\nSame paragraph.' },
      { kind: 'ul', items: ['one', 'two'] },
      { kind: 'p', text: 'Last.' },
    ]);
  });

  it('ignores empty input', () => {
    expect(toBlocks('  \n\n ')).toEqual([]);
  });
});

describe('AiText', () => {
  it('renders HTML from the model as literal text, never as markup', () => {
    const { container } = render(<AiText text={'<b>bold</b> <img src=x onerror="alert(1)"><script>alert(1)</script>'} />);
    expect(screen.getByText(/<b>bold<\/b>/)).toBeInTheDocument();
    expect(container.querySelector('b, img, script')).toBeNull();
  });

  it('renders bullet lines as a list', () => {
    render(<AiText text={'Ideas:\n\n- Cook at home twice a week\n- Review subscriptions'} />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Cook at home twice a week',
      'Review subscriptions',
    ]);
  });
});
