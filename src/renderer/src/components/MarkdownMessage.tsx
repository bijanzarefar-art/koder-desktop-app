import { useState } from 'react';
import { Check, Copy, SquareTerminal } from 'lucide-react';
import { useI18n } from '@renderer/i18n/I18nContext';
import { BdiToken, LtrBlock } from './ui/bidi';
import { Button } from './ui/button';

type BlockSegment =
  | { kind: 'prose'; text: string }
  | { kind: 'code'; lang: string; code: string };

function splitCodeFences(text: string): BlockSegment[] {
  const segments: BlockSegment[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = fenceRegex.exec(text);

  while (match !== null) {
    if (match.index > lastIndex) {
      const prose = text.slice(lastIndex, match.index).trim();
      if (prose) segments.push({ kind: 'prose', text: prose });
    }
    segments.push({
      kind: 'code',
      lang: match[1] || 'text',
      code: match[2].replace(/\n$/, ''),
    });
    lastIndex = match.index + match[0].length;
    match = fenceRegex.exec(text);
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex).trim();
    if (tail) segments.push({ kind: 'prose', text: tail });
  }

  if (segments.length === 0 && text.trim()) {
    segments.push({ kind: 'prose', text });
  }
  return segments;
}

function renderInlineTokens(line: string): React.ReactNode[] {
  const parts = line.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return <BdiToken key={idx}>{part.slice(1, -1)}</BdiToken>;
    }
    return <span key={idx}>{part}</span>;
  });
}

function CodeBlock({ lang, code, onSendToTerminal }: { lang: string; code: string; onSendToTerminal?: (text: string) => void }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(code).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div dir="ltr" className="my-2 overflow-hidden rounded-lg border border-border bg-stone-900 text-stone-100">
      <div className="flex items-center justify-between border-b border-stone-700 bg-stone-800 px-3 py-1.5 text-[11px] text-stone-300">
        <span className="font-mono uppercase">{lang}</span>
        <div className="flex items-center gap-1">
        {onSendToTerminal && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="send-to-terminal-btn"
            onClick={() => onSendToTerminal(code)}
            className="h-6 px-2 text-xs text-stone-300 hover:bg-stone-700 hover:text-white"
          >
            <SquareTerminal className="h-3 w-3" />
            <span>{t.code.sendToTerminal}</span>
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          className="h-6 px-2 text-xs text-stone-300 hover:bg-stone-700 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? t.common.copied : t.common.copy}</span>
        </Button>
        </div>
      </div>
      <LtrBlock className="overflow-x-auto p-3 text-xs text-stone-100">
        <pre className="whitespace-pre">{code}</pre>
      </LtrBlock>
    </div>
  );
}

export function MarkdownMessage({ text, onSendToTerminal }: { text: string; onSendToTerminal?: (text: string) => void }) {
  const segments = splitCodeFences(text);

  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {segments.map((seg, idx) => {
        if (seg.kind === 'code') {
          return <CodeBlock key={idx} lang={seg.lang} code={seg.code} onSendToTerminal={onSendToTerminal} />;
        }
        return (
          <div key={idx} className="space-y-1.5">
            {seg.text.split('\n').map((line, lIdx) => (
              <p key={lIdx} dir="auto" className="whitespace-pre-wrap text-start">
                {renderInlineTokens(line)}
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}
