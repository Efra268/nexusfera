'use client';
import './globals.css';
import { Failure } from '@/components/Failure';
/** Only when the outermost layout itself fails, so it brings its own document. */
export default function GlobalError({ retry }: { error: unknown; retry(): void }) { return <html lang="es"><body><title>NEXUSFERA</title><Failure retry={retry} /></body></html>; }
