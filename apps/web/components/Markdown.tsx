'use client';
import { lazy, memo, Suspense } from 'react';
// The parser and maths renderer weigh hundreds of kilobytes: they load only when formatted text is shown.
const Renderer = lazy(() => import('./MarkdownImpl'));

/** Formatted text from the assistant. Plain text stands in for the instant the renderer takes to arrive. */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return <Suspense fallback={<div className="md" style={{ whiteSpace: 'pre-wrap' }}>{text}</div>}><Renderer text={text} /></Suspense>;
});
