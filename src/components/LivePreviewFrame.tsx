import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Maximize2,
  Minimize2,
  RotateCcw,
  Terminal,
  Trash2,
} from 'lucide-react';
import { AuditedFile } from '../types/audit';

export interface PreviewLogEntry {
  id: string;
  level: 'error' | 'warn' | 'load' | 'info' | 'log' | 'debug';
  origin:
    | 'csp'
    | 'network'
    | 'syntax'
    | 'sandbox'
    | 'runtime'
    | 'promise'
    | 'console.error'
    | 'console.warn'
    | 'console.info'
    | 'console.log'
    | 'console.debug'
    | 'console.assert'
    | 'console.table'
    | 'console.dir'
    | 'console.trace'
    | 'iframe';
  message: string;
  line?: number;
  column?: number;
  timestamp: string;
}

export interface HostOutboundMessage {
  id: number;
  type:
    | 'share-map-location'
    | 'ia-draft-feed'
    | 'ia-draft-messenger'
    | 'auth-profile-synced'
    | 'profile-firestore-synced'
    | 'profile-firestore-error'
    | 'enter-guest-mode'
    | 'account-closed-cloud'
    | 'ia-photo-updated'
    | 'sync-agent-remote-update'
    | 'social-connections-hydrated'
    | 'guia-mostrar-na-tela';
  payload: Record<string, unknown>;
}

interface LivePreviewFrameProps {
  activeHtmlFile: AuditedFile | null;
  allFiles?: AuditedFile[];
  findingsCount: number;
  immersiveMode?: boolean;
  hideDiagnostics?: boolean;
  outboundMessage?: HostOutboundMessage | null;
  onDownloadHtml: () => void;
  onOpenAudit: () => void;
  onRequestInstall?: () => void;
  onOpenMaps?: () => void;
  onOpenSousaIA?: () => void;
  onOpenAuth?: (tab?: 'signup' | 'login') => void;
  onSaveProfileFirestore?: (payload: Record<string, unknown>) => void;
  onRequestProfileHydration?: () => void;
  onCloseUserAccount?: (payload: Record<string, unknown>) => void;
  onSignOutSession?: (payload: Record<string, unknown>) => void;
  onUserPhotoUpdated?: (photoUrl: string) => void;
  onSessionRoleChange?: (isFounder: boolean) => void;
  onSyncAdsBoostFirestore?: (payload: Record<string, unknown>) => void;
  onSyncSocialConnection?: (payload: Record<string, unknown>) => void;
}

const SANDBOX_POLICY = 'allow-scripts allow-same-origin allow-forms';

function getLineFromOffset(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function getBaseName(assetPath: string): string {
  const clean = assetPath.split('?')[0].split('#')[0];
  const parts = clean.split('/');
  return parts[parts.length - 1] ?? clean;
}

function formatConsoleArg(arg: unknown): string {
  try {
    if (arg === undefined) return 'undefined';
    if (arg === null) return 'null';
    if (typeof arg === 'string') return arg;
    if (typeof arg === 'bigint') return `${arg.toString()}n`;
    if (typeof arg === 'symbol') return arg.toString();
    if (typeof arg === 'function') {
      return `[Function${arg.name ? `: ${arg.name}` : ''}]`;
    }
    if (arg instanceof Error) {
      return arg.stack || `${arg.name}: ${arg.message}`;
    }
    if (typeof Element !== 'undefined' && arg instanceof Element) {
      const idPart = arg.id ? `#${arg.id}` : '';
      const clsPart =
        typeof arg.className === 'string' && arg.className.trim()
          ? `.${arg.className.trim().split(/\s+/).join('.')}`
          : '';
      return `<${arg.tagName.toLowerCase()}${idPart}${clsPart}>`;
    }
    if (typeof arg === 'object') {
      const seen = new WeakSet<object>();
      const serialized = JSON.stringify(arg, (_key, val: unknown) => {
        if (typeof val === 'bigint') return `${val.toString()}n`;
        if (typeof val === 'function') return `[Function${val.name ? `: ${val.name}` : ''}]`;
        if (val instanceof Error) return `${val.name}: ${val.message}`;
        if (typeof val === 'object' && val !== null) {
          if (seen.has(val)) return '[Circular]';
          seen.add(val);
        }
        return val;
      });
      if (!serialized) return String(arg);
      return serialized.length > 2000 ? `${serialized.slice(0, 2000)}…` : serialized;
    }
    return String(arg);
  } catch {
    return String(arg);
  }
}

interface PreflightIssue {
  origin: 'syntax' | 'network' | 'sandbox';
  level: 'error' | 'warn' | 'load';
  message: string;
  line?: number;
}

function inspectAndPrepareHtmlForSandbox(
  rawHtml: string,
  fileName: string,
  allFiles: AuditedFile[],
  skipHeavySyntaxPreflight = false
): { preparedHtml: string; issues: PreflightIssue[] } {
  const issues: PreflightIssue[] = [];
  let workingHtml = rawHtml;

  if (!skipHeavySyntaxPreflight) {
    const openScripts = (rawHtml.match(/<script\b[^>]*>/gi) ?? []).length;
    const closeScripts = (rawHtml.match(/<\/script>/gi) ?? []).length;
    if (openScripts !== closeScripts) {
      issues.push({
        origin: 'syntax',
        level: 'error',
        message: `Tag <script> desbalanceada em "${fileName}" (${openScripts} abertura(s) vs ${closeScripts} fechamento(s)).`,
      });
    }

    const openStyles = (rawHtml.match(/<style\b[^>]*>/gi) ?? []).length;
    const closeStyles = (rawHtml.match(/<\/style>/gi) ?? []).length;
    if (openStyles !== closeStyles) {
      issues.push({
        origin: 'syntax',
        level: 'error',
        message: `Tag <style> desbalanceada em "${fileName}" (${openStyles} abertura(s) vs ${closeStyles} fechamento(s)).`,
      });
    }

    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(rawHtml, 'text/html');
      const parserError = doc.querySelector('parsererror');
      if (parserError) {
        issues.push({
          origin: 'syntax',
          level: 'error',
          message: `Erro de sintaxe HTML (DOMParser): ${parserError.textContent?.trim() || 'estrutura inválida'}`,
        });
      }
    } catch (err) {
      issues.push({
        origin: 'syntax',
        level: 'error',
        message: `Falha ao analisar HTML via DOMParser: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  const fileByBaseName = new Map<string, AuditedFile>();
  for (const f of allFiles) {
    fileByBaseName.set(f.name.toLowerCase(), f);
  }

  workingHtml = workingHtml.replace(
    /<link\b[^>]*rel\s*=\s*["']stylesheet["'][^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi,
    (fullMatch, href: string, offset: number) => {
      if (/^(https?:|data:|blob:)/i.test(href)) return fullMatch;
      const base = getBaseName(href).toLowerCase();
      const matched = fileByBaseName.get(base);
      if (matched) {
        return `<style data-inlined-from="${matched.name}">\n${matched.content}\n</style>`;
      }
      issues.push({
        origin: 'network',
        level: 'load',
        line: getLineFromOffset(rawHtml, offset),
        message: `CSS relativo "${href}" não pode ser resolvido no sandbox srcDoc (origem opaca) e não está carregado no auditor.`,
      });
      return fullMatch;
    }
  );

  workingHtml = workingHtml.replace(
    /<script\b([^>]*)src\s*=\s*["']([^"']+)["']([^>]*)><\/script>/gi,
    (fullMatch, _pre: string, src: string, _post: string, offset: number) => {
      if (/^(https?:|data:|blob:)/i.test(src)) return fullMatch;
      const base = getBaseName(src).toLowerCase();
      const matched = fileByBaseName.get(base);
      if (matched) {
        const safeCode = matched.content.replace(/<\/script>/gi, '<\\/script>');
        return `<script data-inlined-from="${matched.name}">\n${safeCode}\n</script>`;
      }
      issues.push({
        origin: 'network',
        level: 'load',
        line: getLineFromOffset(rawHtml, offset),
        message: `Script relativo "${src}" não pode ser resolvido no sandbox srcDoc (origem opaca) e não está carregado no auditor.`,
      });
      return fullMatch;
    }
  );

  if (!skipHeavySyntaxPreflight) {
    const scriptRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
    let match: RegExpExecArray | null;
    let blockIndex = 0;
    while ((match = scriptRegex.exec(workingHtml)) !== null) {
      blockIndex++;
      const attrs = match[1] ?? '';
      const code = match[2] ?? '';
      if (/\bsrc\s*=/i.test(attrs) && !code.trim()) continue;
      const typeMatch = /\btype\s*=\s*["']([^"']+)["']/i.exec(attrs);
      const scriptType = typeMatch?.[1]?.toLowerCase() ?? '';
      if (
        scriptType &&
        scriptType !== 'text/javascript' &&
        scriptType !== 'application/javascript'
      ) {
        continue;
      }

      try {
        // eslint-disable-next-line no-new-func
        new Function(code);
      } catch (err) {
        const startLine = getLineFromOffset(rawHtml, match.index + match[0].indexOf('>') + 1);
        issues.push({
          origin: 'syntax',
          level: 'error',
          line: startLine,
          message: `Erro de sintaxe JS no bloco <script> #${blockIndex}: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }
  }

  if (
    !SANDBOX_POLICY.includes('allow-same-origin') &&
    /\b(localStorage|sessionStorage|document\.cookie)\b/.test(workingHtml)
  ) {
    const apiMatch = /\b(localStorage|sessionStorage|document\.cookie)\b/.exec(workingHtml);
    issues.push({
      origin: 'sandbox',
      level: 'warn',
      line: apiMatch ? getLineFromOffset(rawHtml, apiMatch.index) : undefined,
      message: `Uso de ${apiMatch?.[1] ?? 'Storage'} detectado: sob sandbox="${SANDBOX_POLICY}" (sem allow-same-origin), acessos a Storage/Cookie lançam SecurityError isolado.`,
    });
  }

  return { preparedHtml: workingHtml, issues };
}

function buildSandboxDiagnosticBridge(channelId: string, hostOrigin: string): string {
  const safeChannel = JSON.stringify(channelId);
  const safeOrigin = JSON.stringify(hostOrigin);
  // Single-line probe injected right after <head> so original HTML/JS line numbers stay intact
  const baseTag = hostOrigin ? `<base href="${hostOrigin}${import.meta.env.BASE_URL}">` : '';
  return `${baseTag}<script>(function(){var CH=${safeChannel};var HOST_ORIGIN=${safeOrigin};function resolveUrl(u){var s=typeof u==='string'?u:(u&&u.url)||'';if(HOST_ORIGIN&&/^\\/(?!\\/)/.test(s))return HOST_ORIGIN+s;return s;}function fmt(a){try{if(a===undefined)return 'undefined';if(a===null)return 'null';if(typeof a==='string')return a;if(typeof a==='bigint')return a.toString()+'n';if(typeof a==='symbol')return a.toString();if(typeof a==='function')return '[Function'+(a.name?': '+a.name:'')+']';if(a instanceof Error)return a.stack||(a.name+': '+a.message);if(a&&a.nodeType===1){var id=a.id?'#'+a.id:'';var cls=(typeof a.className==='string'&&a.className.trim())?'.'+a.className.trim().split(/\\s+/).join('.'):'';return '<'+String(a.tagName||'el').toLowerCase()+id+cls+'>';}if(typeof a==='object'){var seen=[];var s=JSON.stringify(a,function(_,v){if(typeof v==='bigint')return v.toString()+'n';if(typeof v==='function')return '[Function'+(v.name?': '+v.name:'')+']';if(v instanceof Error)return v.name+': '+v.message;if(typeof v==='object'&&v!==null){if(seen.indexOf(v)!==-1)return '[Circular]';seen.push(v);}return v;});if(!s)return String(a);return s.length>2000?s.slice(0,2000)+'…':s;}return String(a);}catch(_){return String(a);}}function send(p){try{window.parent.postMessage(Object.assign({source:'sousa-sphere-preview',channelId:CH,timestamp:new Date().toLocaleTimeString('pt-BR')},p), window.location.origin);}catch(_){}}document.addEventListener('securitypolicyviolation',function(e){send({level:'error',origin:'csp',message:'Violação de CSP ('+(e.violatedDirective||e.effectiveDirective||'desconhecida')+'): bloqueado '+(e.blockedURI||'inline'),line:e.lineNumber||undefined,column:e.columnNumber||undefined});});window.addEventListener('error',function(e){if(e&&e.target&&e.target!==window){var el=e.target;var tag=(el.tagName||'RESOURCE').toLowerCase();var resUrl=el.currentSrc||el.src||el.href||el.data||'';if(tag==='img'&&el.dataset&&el.dataset.wolverineHealed==='1')return;var isExt=/^(https?:)?\\/\\//i.test(resUrl);send({level:'load',origin:'network',message:(isExt?'Falha ao carregar recurso externo <':'Falha de rede/carregamento em <')+tag+'>'+(resUrl?': '+resUrl:'')});return;}var msg=(e&&e.message)||'Erro de execução desconhecido';var orig=/SyntaxError/i.test(msg)?'syntax':/SecurityError|sandbox|origin/i.test(msg)?'sandbox':'runtime';send({level:'error',origin:orig,message:msg,line:e&&e.lineno?e.lineno:undefined,column:e&&e.colno?e.colno:undefined});},true);window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;var txt=fmt(r);if(/WOLVERINE_LOCAL_HTTP_BLOCKED|WOLVERINE_CIRCUIT_OPEN/i.test(txt))return;var orig=/SecurityError|sandbox/i.test(txt)?'sandbox':'promise';send({level:'error',origin:orig,message:'Promise rejeitada sem tratamento: '+txt});});if(typeof window.fetch==='function'){var of=window.fetch;window.fetch=function(input,init){var rawUrl=typeof input==='string'?input:(input&&input.url)||'';var fixedUrl=resolveUrl(rawUrl);var nextInput=(typeof input==='string'&&fixedUrl!==rawUrl)?fixedUrl:input;return of.call(this,nextInput,init).then(function(res){if(res&&res.status>=500){send({level:'load',origin:'network',message:'Falha HTTP '+res.status+' em fetch('+fixedUrl+')'});}return res;},function(err){var em=fmt(err);if(!/WOLVERINE_LOCAL_HTTP_BLOCKED|WOLVERINE_CIRCUIT_OPEN|AbortError/i.test(em)){send({level:'load',origin:'network',message:'Erro de rede em fetch('+(fixedUrl||'desconhecida')+'): '+em});}throw err;});};}if(typeof XMLHttpRequest!=='undefined'){var xo=XMLHttpRequest.prototype.open;var xs=XMLHttpRequest.prototype.send;XMLHttpRequest.prototype.open=function(m,u){var fixed=resolveUrl(String(u||''));this.__scUrl=fixed;this.__scMethod=String(m||'GET');return xo.call(this,m,fixed,arguments[2]!==false,arguments[3],arguments[4]);};XMLHttpRequest.prototype.send=function(){var self=this;this.addEventListener('error',function(){send({level:'load',origin:'network',message:'Erro de rede XHR '+self.__scMethod+' '+self.__scUrl});});this.addEventListener('timeout',function(){send({level:'load',origin:'network',message:'Timeout XHR '+self.__scMethod+' '+self.__scUrl});});this.addEventListener('load',function(){if(self.status>=500){send({level:'load',origin:'network',message:'Falha HTTP '+self.status+' em XHR '+self.__scMethod+' '+self.__scUrl});}});return xs.apply(this,arguments);};}['error','warn','info','log','debug'].forEach(function(lvl){var orig=console[lvl];console[lvl]=function(){var args=Array.prototype.slice.call(arguments);send({level:lvl,origin:'console.'+lvl,message:args.map(fmt).join(' ')});if(orig){return orig.apply(console,arguments);}};});var origAssert=console.assert;console.assert=function(cond){var rest=Array.prototype.slice.call(arguments,1);if(!cond){send({level:'error',origin:'console.assert',message:'Assertion failed'+(rest.length?': '+rest.map(fmt).join(' '):'')});}if(origAssert){return origAssert.apply(console,arguments);}};['table','dir'].forEach(function(fn){var orig=console[fn];console[fn]=function(){var args=Array.prototype.slice.call(arguments);send({level:'log',origin:'console.'+fn,message:args.map(fmt).join(' ')});if(orig){return orig.apply(console,arguments);}};});var origTrace=console.trace;console.trace=function(){var args=Array.prototype.slice.call(arguments);var st=(new Error()).stack||'';var cleanSt=st.split('\\n').slice(2,6).join(' | ');send({level:'debug',origin:'console.trace',message:(args.length?args.map(fmt).join(' ')+' — ':'')+(cleanSt||'trace')});if(origTrace){return origTrace.apply(console,arguments);}};var origClear=console.clear;console.clear=function(){send({type:'clear'});if(origClear){return origClear.apply(console,arguments);}};window.__scBridgeActive=true;var readySent=false;function emitReady(){if(readySent)return;readySent=true;send({type:'ready'});}window.addEventListener('message',function(e){if(e&&e.data&&e.data.source==='sousa-sphere-host'&&e.data.channelId===CH&&e.data.type==='ping'){send({type:'ready'});}});document.addEventListener('DOMContentLoaded',emitReady);window.addEventListener('load',emitReady);if(document.readyState!=='loading'){emitReady();}})();</script>`;
}

function injectSandboxBridge(html: string, channelId: string): string {
  const hostOrigin =
    typeof window !== 'undefined' && /^https?:/i.test(window.location.origin)
      ? window.location.origin
      : '';
  const probe = buildSandboxDiagnosticBridge(channelId, hostOrigin);
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (match) => `${match}${probe}`);
  }
  if (/<html\b[^>]*>/i.test(html)) {
    return html.replace(/<html\b[^>]*>/i, (match) => `${match}<head>${probe}</head>`);
  }
  return `${probe}${html}`;
}

interface ContentWindowHookOptions {
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  channelId: string;
  onLog: (entry: Omit<PreviewLogEntry, 'id' | 'timestamp'> & { timestamp?: string }) => void;
  onClear: () => void;
  onReady: () => void;
  onRequestInstall?: () => void;
  onOpenMaps?: () => void;
  onOpenSousaIA?: () => void;
  onOpenAuth?: (tab?: 'signup' | 'login') => void;
  onOpenAudit?: () => void;
  onSaveProfileFirestore?: (payload: Record<string, unknown>) => void;
  onRequestProfileHydration?: () => void;
  onCloseUserAccount?: (payload: Record<string, unknown>) => void;
  onSignOutSession?: (payload: Record<string, unknown>) => void;
  onUserPhotoUpdated?: (photoUrl: string) => void;
  onSessionRoleChange?: (isFounder: boolean) => void;
  onSyncAdsBoostFirestore?: (payload: Record<string, unknown>) => void;
  onSyncSocialConnection?: (payload: Record<string, unknown>) => void;
}

/**
 * Monitors console outputs and runtime JS errors from the iframe's contentWindow,
 * relaying them to the parent window's console and the Auditor Técnico log panel.
 * Combines a verified `message` event listener for the injected sandbox script
 * with a direct `contentWindow` hook fallback when same-origin access is available.
 */
function useIframeContentWindowLogs({
  iframeRef,
  channelId,
  onLog,
  onClear,
  onReady,
  onRequestInstall,
  onOpenMaps,
  onOpenSousaIA,
  onOpenAuth,
  onOpenAudit,
  onSaveProfileFirestore,
  onRequestProfileHydration,
  onCloseUserAccount,
  onSignOutSession,
  onUserPhotoUpdated,
  onSessionRoleChange,
  onSyncAdsBoostFirestore,
  onSyncSocialConnection,
}: ContentWindowHookOptions) {
  const cleanupDirectHookRef = useRef<(() => void) | null>(null);

  const detachDirectHook = useCallback(() => {
    if (cleanupDirectHookRef.current) {
      cleanupDirectHookRef.current();
      cleanupDirectHookRef.current = null;
    }
  }, []);

  // Direct contentWindow console/error hook (gracefully bypassed under opaque-origin sandbox)
  const attachContentWindowMonitor = useCallback(
    (contentWin: Window | null) => {
      detachDirectHook();
      if (!contentWin) return;

      try {
        const winRecord = contentWin as Window & {
          console: Console;
          __scBridgeActive?: boolean;
          __scDirectHooked?: boolean;
        };

        // If the injected sandbox bridge is already active on this contentWindow, avoid double-logging
        if (winRecord.__scBridgeActive || winRecord.__scDirectHooked) {
          return;
        }

        const iframeConsole = winRecord.console;
        const methods: Array<'error' | 'warn' | 'info' | 'log' | 'debug'> = [
          'error',
          'warn',
          'info',
          'log',
          'debug',
        ];
        const originals = new Map<string, (...args: never[]) => void>();

        for (const method of methods) {
          const originalFn = iframeConsole[method]?.bind(iframeConsole);
          if (!originalFn) continue;
          originals.set(method, originalFn);
          iframeConsole[method] = (...args: unknown[]) => {
            onLog({
              level: method,
              origin: `console.${method}` as PreviewLogEntry['origin'],
              message: args.map(formatConsoleArg).join(' '),
            });
            originalFn(...args);
          };
        }

        const origAssert = iframeConsole.assert?.bind(iframeConsole);
        if (origAssert) {
          originals.set('assert', origAssert);
          iframeConsole.assert = (condition?: boolean, ...args: unknown[]) => {
            if (!condition) {
              onLog({
                level: 'error',
                origin: 'console.assert',
                message: `Assertion failed${args.length ? `: ${args.map(formatConsoleArg).join(' ')}` : ''}`,
              });
            }
            origAssert(condition, ...args);
          };
        }

        const origClear = iframeConsole.clear?.bind(iframeConsole);
        if (origClear) {
          originals.set('clear', origClear);
          iframeConsole.clear = () => {
            onClear();
            origClear();
          };
        }

        const handleWinError = (event: Event) => {
          const target = event.target as
            | (HTMLElement & { currentSrc?: string; src?: string; href?: string; data?: string })
            | null;
          if (target && target !== (contentWin as unknown)) {
            const tag = (target.tagName || 'RESOURCE').toLowerCase();
            const resUrl = target.currentSrc || target.src || target.href || target.data || '';
            const isExternal = /^(https?:)?\/\//i.test(resUrl);
            onLog({
              level: 'load',
              origin: 'network',
              message: `${
                isExternal
                  ? `Falha ao carregar recurso externo <${tag}>`
                  : `Falha de rede/carregamento em <${tag}>`
              }${resUrl ? `: ${resUrl}` : ''}`,
            });
            return;
          }

          const errEvent = event as ErrorEvent;
          const msg = errEvent.message || 'Erro de execução JS no contentWindow';
          onLog({
            level: 'error',
            origin: /SyntaxError/i.test(msg) ? 'syntax' : 'runtime',
            message: msg,
            line: errEvent.lineno || undefined,
            column: errEvent.colno || undefined,
          });
        };

        const handleWinRejection = (event: PromiseRejectionEvent) => {
          onLog({
            level: 'error',
            origin: 'promise',
            message: `Promise rejeitada sem tratamento: ${formatConsoleArg(event.reason)}`,
          });
        };

        contentWin.addEventListener('error', handleWinError, true);
        contentWin.addEventListener('unhandledrejection', handleWinRejection);
        winRecord.__scDirectHooked = true;

        cleanupDirectHookRef.current = () => {
          try {
            originals.forEach((orig, method) => {
              (iframeConsole as unknown as Record<string, (...args: never[]) => void>)[method] =
                orig;
            });
            contentWin.removeEventListener('error', handleWinError, true);
            contentWin.removeEventListener('unhandledrejection', handleWinRejection);
            winRecord.__scDirectHooked = false;
          } catch {
            // contentWindow already unloaded or cross-origin
          }
        };
      } catch {
        // Expected SecurityError under opaque-origin sandbox (no allow-same-origin):
        // console logs are relayed securely through the injected script + message listener below.
      }
    },
    [detachDirectHook, onClear, onLog]
  );

  // Verified window 'message' listener bound strictly to iframeRef.current.contentWindow + channelId
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      if (event.origin !== window.location.origin) {
        return;
      }
      const data = event.data;
      if (!data || data.source !== 'sousa-sphere-preview') {
        return;
      }

      if (data.type === 'request-pwa-install') {
        onRequestInstall?.();
        return;
      }

      if (data.type === 'open-google-maps') {
        onOpenMaps?.();
        return;
      }

      if (data.type === 'open-sousa-ia') {
        onOpenSousaIA?.();
        return;
      }

      if (data.type === 'open-auth-modal') {
        const requestedTab = data.tab === 'login' ? 'login' : 'signup';
        onOpenAuth?.(requestedTab);
        return;
      }

      if (data.type === 'open-auditor-panel') {
        onOpenAudit?.();
        return;
      }

      if (data.type === 'save-profile-firestore') {
        onSaveProfileFirestore?.((data.payload as Record<string, unknown>) || {});
        return;
      }

      if (data.type === 'request-profile-hydration') {
        onRequestProfileHydration?.();
        return;
      }

      if (data.type === 'close-user-account') {
        onCloseUserAccount?.((data.payload as Record<string, unknown>) || {});
        return;
      }

      if (data.type === 'sign-out-session') {
        onSignOutSession?.((data.payload as Record<string, unknown>) || {});
        return;
      }

      if (data.type === 'user-photo-updated') {
        const photoUrl = String((data.payload as Record<string, unknown> | undefined)?.photoUrl || '').trim();
        if (photoUrl) onUserPhotoUpdated?.(photoUrl);
        return;
      }

      if (data.type === 'session-role-changed') {
        const isFounder = Boolean((data.payload as Record<string, unknown> | undefined)?.isFounder);
        onSessionRoleChange?.(isFounder);
        return;
      }

      if (data.type === 'sync-ads-boost-firestore') {
        onSyncAdsBoostFirestore?.((data.payload as Record<string, unknown>) || {});
        return;
      }

      if (data.type === 'sync-social-connection') {
        onSyncSocialConnection?.((data.payload as Record<string, unknown>) || {});
        return;
      }

      if (data.channelId !== channelId) {
        return;
      }

      if (data.type === 'ready') {
        onReady();
        onRequestProfileHydration?.();
        return;
      }

      if (data.type === 'clear') {
        onClear();
        return;
      }

      const validLevels: PreviewLogEntry['level'][] = [
        'error',
        'warn',
        'load',
        'info',
        'log',
        'debug',
      ];
      if (validLevels.includes(data.level)) {
        onLog({
          level: data.level,
          origin: data.origin ?? 'runtime',
          message: String(data.message ?? 'Evento capturado no contentWindow do iframe.'),
          line: typeof data.line === 'number' ? data.line : undefined,
          column: typeof data.column === 'number' ? data.column : undefined,
          timestamp: typeof data.timestamp === 'string' ? data.timestamp : undefined,
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      detachDirectHook();
    };
  }, [
    iframeRef,
    channelId,
    onLog,
    onClear,
    onReady,
    onRequestInstall,
    onOpenMaps,
    onOpenSousaIA,
    onOpenAuth,
    onOpenAudit,
    onSaveProfileFirestore,
    onRequestProfileHydration,
    onCloseUserAccount,
    onSignOutSession,
    onUserPhotoUpdated,
    onSessionRoleChange,
    onSyncAdsBoostFirestore,
    onSyncSocialConnection,
    detachDirectHook,
  ]);

  return { attachContentWindowMonitor };
}

export const LivePreviewFrame: React.FC<LivePreviewFrameProps> = ({
  activeHtmlFile,
  allFiles = [],
  findingsCount,
  immersiveMode = false,
  hideDiagnostics = false,
  outboundMessage = null,
  onDownloadHtml,
  onOpenAudit,
  onRequestInstall,
  onOpenMaps,
  onOpenSousaIA,
  onOpenAuth,
  onSaveProfileFirestore,
  onRequestProfileHydration,
  onCloseUserAccount,
  onSignOutSession,
  onUserPhotoUpdated,
  onSessionRoleChange,
  onSyncAdsBoostFirestore,
  onSyncSocialConnection,
}) => {
  const [previewKey, setPreviewKey] = useState(0);
  const [logs, setLogs] = useState<PreviewLogEntry[]>([]);
  const [logFilter, setLogFilter] = useState<'all' | 'errors' | 'warn' | 'info'>('all');
  const [logsOpen, setLogsOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [frameBooted, setFrameBooted] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const handledIframeErrorsRef = useRef<WeakSet<Event>>(new WeakSet());
  const seqRef = useRef(1);

  const channelId = useMemo(
    () => `preview-${activeHtmlFile?.id ?? 'none'}-${previewKey}`,
    [activeHtmlFile?.id, previewKey]
  );

  const appendLog = useCallback(
    (entry: Omit<PreviewLogEntry, 'id' | 'timestamp'> & { timestamp?: string }) => {
      const record: PreviewLogEntry = {
        id: `log-${seqRef.current++}`,
        level: entry.level,
        origin: entry.origin,
        message: entry.message,
        line: entry.line,
        column: entry.column,
        timestamp: entry.timestamp ?? new Date().toLocaleTimeString('pt-BR'),
      };

      const location =
        typeof record.line === 'number'
          ? ` (linha ${record.line}${typeof record.column === 'number' ? `:${record.column}` : ''})`
          : '';
      const prefix = `[SOUSA Sphere · iframe][${record.origin}]`;
      const payload = {
        file: activeHtmlFile?.name ?? null,
        sandbox: SANDBOX_POLICY,
        origin: record.origin,
        message: record.message,
        line: record.line ?? null,
        column: record.column ?? null,
        timestamp: record.timestamp,
      };

      // Relay every iframe console output & runtime error into the parent window's console
      if (record.level === 'error' || record.level === 'load') {
        console.error(`${prefix} ${record.message}${location}`, payload);
      } else if (record.level === 'warn') {
        console.warn(`${prefix} ${record.message}${location}`, payload);
      } else if (record.level === 'info') {
        console.info(`${prefix} ${record.message}${location}`, payload);
      } else if (record.level === 'debug') {
        console.debug(`${prefix} ${record.message}${location}`, payload);
      } else {
        console.info(`${prefix} ${record.message}${location}`, payload);
      }

      setLogs((prev) => [record, ...prev]);
      if (record.level === 'error' || record.level === 'load') {
        setLogsOpen(true);
      }
    },
    [activeHtmlFile?.name]
  );

  const handleClearFromIframe = useCallback(() => {
    setLogs([]);
    console.info('[SOUSA Sphere · iframe][console.clear] Console limpo pelo documento carregado.');
  }, []);

  const handleReady = useCallback(() => {
    setFrameBooted(true);
  }, []);

  const { attachContentWindowMonitor } = useIframeContentWindowLogs({
    iframeRef,
    channelId,
    onLog: appendLog,
    onClear: handleClearFromIframe,
    onReady: handleReady,
    onRequestInstall,
    onOpenMaps,
    onOpenSousaIA,
    onOpenAuth,
    onOpenAudit,
    onSaveProfileFirestore,
    onRequestProfileHydration,
    onCloseUserAccount,
    onSignOutSession,
    onUserPhotoUpdated,
    onSessionRoleChange,
    onSyncAdsBoostFirestore,
    onSyncSocialConnection,
  });

  useEffect(() => {
    if (!outboundMessage || !iframeRef.current?.contentWindow) return;
    try {
      iframeRef.current.contentWindow.postMessage(
        {
          source: 'sousa-sphere-host',
          type: outboundMessage.type,
          payload: outboundMessage.payload,
        },
        window.location.origin
      );
    } catch {
      // noop
    }
  }, [outboundMessage]);

  const preflight = useMemo(() => {
    if (!activeHtmlFile || !activeHtmlFile.content.trim()) {
      return { srcDoc: null, issues: [] as PreflightIssue[] };
    }
    const { preparedHtml, issues } = inspectAndPrepareHtmlForSandbox(
      activeHtmlFile.content,
      activeHtmlFile.name,
      allFiles,
      immersiveMode
    );
    return {
      srcDoc: injectSandboxBridge(preparedHtml.replace(/<head([^>]*)>/i, '<head$1><script>/*SOUSA LITE*/(function(){if(window.__sousaLite)return;window.__sousaLite=1;var si=window.setInterval.bind(window);window.setInterval=function(fn,d){try{var s=String(fn);var heavy=/querySelector|innerText|getElementsBy|TreeWalker/.test(s);var vital=/record|cooldown|countdown/i.test(s);if(heavy&&!vital&&(!d||d<15000))d=15000;if(heavy&&typeof fn==="function"){var f=fn;fn=function(){if(document.hidden)return;return f.apply(this,arguments)}}}catch(e){}return si(fn,d)};})();</script><base href="' + import.meta.env.BASE_URL + '">'), channelId),
      issues,
    };
  }, [activeHtmlFile, allFiles, channelId, immersiveMode]);

  useEffect(() => {
    setLogs([]);
    setFrameBooted(false);

    if (!activeHtmlFile) return;

    const trimmed = activeHtmlFile.content.trim();
    if (!trimmed) {
      appendLog({
        level: 'load',
        origin: 'iframe',
        message: `O arquivo "${activeHtmlFile.name}" está vazio e não pôde ser renderizado no iframe.`,
      });
      return;
    }

    if (!/<(html|body|div|main|header|section|!doctype)\b/i.test(trimmed)) {
      appendLog({
        level: 'warn',
        origin: 'syntax',
        message: `O arquivo "${activeHtmlFile.name}" não contém tags estruturais HTML reconhecíveis.`,
      });
    }

    for (const issue of preflight.issues) {
      appendLog(issue);
    }
  }, [activeHtmlFile?.id, activeHtmlFile?.content, preflight.issues, previewKey, appendLog]);

  useEffect(() => {
    const handleCspViolation = (event: SecurityPolicyViolationEvent) => {
      appendLog({
        level: 'error',
        origin: 'csp',
        line: event.lineNumber || undefined,
        column: event.columnNumber || undefined,
        message: `Violação de CSP no host (${event.violatedDirective || event.effectiveDirective}): bloqueado "${event.blockedURI || 'inline'}"`,
      });
    };

    document.addEventListener('securitypolicyviolation', handleCspViolation);
    return () => document.removeEventListener('securitypolicyviolation', handleCspViolation);
  }, [appendLog]);

  useEffect(() => {
    if (!preflight.srcDoc || frameBooted) return;
    // Failsafe para nunca travar o iframe oculto em opacity-0 caso o postMessage 'ready' atrase ou seja bloqueado
    const revealTimer = window.setTimeout(() => {
      setFrameBooted(true);
    }, 900);
    const diagnosticTimer = window.setTimeout(() => {
      appendLog({
        level: 'load',
        origin: 'iframe',
        message:
          'O documento injetado no iframe não sinalizou inicialização (DOMContentLoaded) após 4s. Possível bloqueio de CSP, restrição de sandbox, falha de rede em script externo ou erro fatal de sintaxe.',
      });
    }, 4000);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(diagnosticTimer);
    };
  }, [preflight.srcDoc, frameBooted, channelId, appendLog]);

  const recordIframeElementError = useCallback(
    (iframe: HTMLIFrameElement, nativeEvent: Event, sourceLabel: 'dom-listener' | 'react-onError') => {
      if (handledIframeErrorsRef.current.has(nativeEvent)) {
        return;
      }
      handledIframeErrorsRef.current.add(nativeEvent);

      const activeSandbox = iframe?.sandbox?.value ?? SANDBOX_POLICY;
      const hasWindow = Boolean(iframe?.contentWindow);
      const resourceTarget = nativeEvent.target as
        | (HTMLElement & { currentSrc?: string; src?: string; href?: string; data?: string })
        | null;
      const externalUrl =
        resourceTarget?.currentSrc ||
        resourceTarget?.src ||
        resourceTarget?.href ||
        resourceTarget?.data ||
        iframe.getAttribute('src') ||
        '';
      const errorMsg = nativeEvent instanceof ErrorEvent ? nativeEvent.message : '';
      const isSecurityViolation =
        /SecurityError|CSP|Content Security Policy|sandbox|cross-origin|blocked|permission/i.test(
          errorMsg
        ) || !hasWindow;
      const isCspError = /CSP|Content Security Policy/i.test(errorMsg);
      const fileName = activeHtmlFile?.name ?? 'documento';

      console.error(`[Auditor Técnico · LivePreviewFrame][iframe:${sourceLabel}]`, {
        file: fileName,
        sandbox: activeSandbox,
        hasContentWindow: hasWindow,
        externalResource: externalUrl || null,
        securityViolation: isSecurityViolation,
        errorMessage: errorMsg || null,
        contentLength: activeHtmlFile?.content.length ?? 0,
        eventType: nativeEvent.type,
      });

      const detail = isSecurityViolation
        ? `Violação de segurança/sandboxing (${activeSandbox}) capturada no <iframe> para "${fileName}"${errorMsg ? `: ${errorMsg}` : ' — acesso ou inicialização bloqueados pela política de segurança.'}`
        : externalUrl
          ? `Falha ao carregar recurso externo no elemento <iframe> (${externalUrl}) durante a prévia de "${fileName}".`
          : `Falha de carregamento de recurso externo ou documento capturada no listener 'error' do <iframe> para "${fileName}"${errorMsg ? `: ${errorMsg}` : ''}.`;

      appendLog({
        level: isSecurityViolation ? 'error' : 'load',
        origin: isCspError
          ? 'csp'
          : isSecurityViolation
            ? 'sandbox'
            : externalUrl
              ? 'network'
              : 'iframe',
        message: detail,
        line: nativeEvent instanceof ErrorEvent && nativeEvent.lineno ? nativeEvent.lineno : undefined,
        column: nativeEvent instanceof ErrorEvent && nativeEvent.colno ? nativeEvent.colno : undefined,
      });
    },
    [activeHtmlFile?.content.length, activeHtmlFile?.name, appendLog]
  );

  // Explicit native DOM 'error' listener on the <iframe> element to capture external resource load failures
  useEffect(() => {
    const iframeEl = iframeRef.current;
    if (!iframeEl) return;

    const handleNativeIframeError = (event: Event) => {
      recordIframeElementError(iframeEl, event, 'dom-listener');
    };

    iframeEl.addEventListener('error', handleNativeIframeError, true);
    return () => {
      iframeEl.removeEventListener('error', handleNativeIframeError, true);
    };
  }, [channelId, preflight.srcDoc, recordIframeElementError]);

  const handleIframeError = (event: React.SyntheticEvent<HTMLIFrameElement, Event>) => {
    recordIframeElementError(event.currentTarget, event.nativeEvent, 'react-onError');
  };

  const handleIframeLoad = (event: React.SyntheticEvent<HTMLIFrameElement, Event>) => {
    const iframe = event.currentTarget;
    const fileName = activeHtmlFile?.name ?? 'documento';

    if (!activeHtmlFile?.content.trim()) {
      console.error('[LivePreviewFrame][iframe:onLoad-empty]', { file: fileName });
      appendLog({
        level: 'load',
        origin: 'iframe',
        message: `Evento onLoad disparado, mas o conteúdo de "${fileName}" está vazio.`,
      });
      return;
    }

    if (!iframe.contentWindow) {
      console.error('[LivePreviewFrame][iframe:onLoad-no-window]', {
        file: fileName,
        sandbox: iframe.sandbox?.value ?? SANDBOX_POLICY,
      });
      appendLog({
        level: 'load',
        origin: 'sandbox',
        message: `O iframe disparou onLoad sem contentWindow disponível para "${fileName}" (possível bloqueio de sandbox/CSP).`,
      });
      return;
    }

    // Revela imediatamente o iframe assim que o documento termina de carregar
    setFrameBooted(true);

    // Attach direct contentWindow monitor if same-origin, or rely on verified postMessage bridge
    attachContentWindowMonitor(iframe.contentWindow);

    try {
      iframe.contentWindow.postMessage(
        { source: 'sousa-sphere-host', channelId, type: 'ping' },
        window.location.origin
      );
    } catch (err) {
      console.error('[LivePreviewFrame][iframe:postMessage-failed]', {
        file: fileName,
        sandbox: iframe.sandbox?.value ?? SANDBOX_POLICY,
        error: err,
      });
      appendLog({
        level: 'error',
        origin: 'sandbox',
        message: `Falha ao comunicar com o iframe sob sandbox ("${fileName}"): ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleCopyLogs = async () => {
    if (logs.length === 0) return;
    const text = [...logs]
      .reverse()
      .map((entry) => {
        const loc =
          typeof entry.line === 'number'
            ? ` (linha ${entry.line}${typeof entry.column === 'number' ? `:${entry.column}` : ''})`
            : '';
        return `${entry.timestamp} [${entry.origin}] ${entry.message}${loc}`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLogs(true);
      window.setTimeout(() => setCopiedLogs(false), 1800);
    } catch {
      console.warn('[SOUSA Sphere · iframe] Não foi possível copiar os logs para a área de transferência.');
    }
  };

  const errorCount = logs.filter((l) => l.level === 'error' || l.level === 'load').length;
  const warnCount = logs.filter((l) => l.level === 'warn').length;
  const infoCount = logs.filter(
    (l) => l.level === 'info' || l.level === 'log' || l.level === 'debug'
  ).length;

  const visibleLogs = useMemo(() => {
    if (logFilter === 'all') return logs;
    if (logFilter === 'errors') return logs.filter((l) => l.level === 'error' || l.level === 'load');
    if (logFilter === 'warn') return logs.filter((l) => l.level === 'warn');
    return logs.filter((l) => l.level === 'info' || l.level === 'log' || l.level === 'debug');
  }, [logs, logFilter]);

  if (immersiveMode) {
    return (
      <div className="relative min-h-0 flex-1 w-full overflow-hidden bg-white">
        {!frameBooted && activeHtmlFile && preflight.srcDoc && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex flex-col bg-white"
          >
            <div className="h-14 w-full bg-[#0A1642] border-b-2 border-[#FFD700]" />
            <div className="mx-auto grid w-full max-w-[1320px] grid-cols-1 gap-4 px-4 pt-5 md:grid-cols-[244px_minmax(0,1fr)_292px]">
              <div className="hidden h-72 rounded-xl border border-slate-200 bg-slate-50/80 md:block" />
              <div className="space-y-4">
                <div className="h-44 rounded-xl border border-slate-200 bg-slate-50/80" />
                <div className="h-32 rounded-xl border border-slate-200 bg-slate-50/80" />
              </div>
              <div className="hidden h-72 rounded-xl border border-slate-200 bg-slate-50/80 md:block" />
            </div>
          </div>
        )}
        {activeHtmlFile && preflight.srcDoc ? (
          <iframe
            ref={iframeRef}
            key={channelId}
            srcDoc={preflight.srcDoc}
            title={`SOUSA Sphere — ${activeHtmlFile.name}`}
            sandbox={SANDBOX_POLICY}
            onError={handleIframeError}
            onLoad={handleIframeLoad}
            className={`block h-full w-full border-0 bg-white transition-opacity duration-150 ${
              frameBooted ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : (
          <div className="flex h-full items-center justify-center p-8 text-sm text-slate-600">
            Nenhum arquivo HTML válido carregado.
          </div>
        )}

        {!hideDiagnostics && (errorCount > 0 || logsOpen) && (
          <div className="fixed left-4 bottom-4 z-40 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLogsOpen((open) => !open)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-sm transition-colors whitespace-nowrap tabular-nums ${
                errorCount > 0
                  ? 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                  : 'border-slate-300 bg-white text-[#0A1642] hover:bg-slate-50'
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
              Diagnóstico ({errorCount})
            </button>
          </div>
        )}

        {!hideDiagnostics && logsOpen && (
          <section
            aria-label="Log de console do iframe espelhado na janela principal"
            className="fixed right-4 bottom-16 left-4 z-50 rounded-lg border border-slate-300 bg-white shadow-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 tabular-nums">
                <AlertTriangle
                  className={`h-3.5 w-3.5 ${errorCount > 0 ? 'text-red-700' : 'text-slate-500'}`}
                />
                <span className="font-semibold text-[#0A1642]">Console do iframe</span>
                <span aria-hidden="true">·</span>
                <span>Erros: {errorCount}</span>
                <span aria-hidden="true">·</span>
                <span>Avisos: {warnCount}</span>
              </div>
              <button
                type="button"
                onClick={() => setLogsOpen(false)}
                className="rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Fechar
              </button>
            </div>
            {visibleLogs.length === 0 ? (
              <div className="px-4 py-3 text-xs text-slate-500">
                Nenhuma mensagem registrada no console do iframe.
              </div>
            ) : (
              <ul className="max-h-44 divide-y divide-slate-200 overflow-y-auto font-mono text-xs">
                {visibleLogs.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-3 px-4 py-2">
                    <span className="shrink-0 text-slate-400 tabular-nums">{entry.timestamp}</span>
                    <span className="shrink-0 font-semibold text-[#0A1642]">[{entry.origin}]</span>
                    <span className="min-w-0 flex-1 break-words text-slate-800">{entry.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    );
  }

  return (
    <div
      className={
        expanded
          ? 'fixed inset-0 z-50 flex flex-col gap-2 bg-[#F6F8FB] p-3'
          : 'flex h-[calc(100vh-5.75rem)] w-full flex-col gap-2.5'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
          <span className="font-mono font-medium text-[#0A1642]">
            {activeHtmlFile?.name ?? 'Nenhum HTML selecionado'}
          </span>
          {errorCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-red-700 tabular-nums">
                {errorCount} erro(s) capturado(s)
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0A1642] transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {expanded ? 'Sair da tela cheia' : 'Tela cheia'}
          </button>

          <button
            type="button"
            onClick={() => setLogsOpen((open) => !open)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
              errorCount > 0
                ? 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                : logsOpen
                  ? 'border-[#0A1642] bg-[#0A1642]/5 text-[#0A1642] hover:bg-[#0A1642]/10'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Console ({logs.length})
          </button>

          <button
            type="button"
            onClick={() => setPreviewKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reiniciar
          </button>

          <button
            type="button"
            onClick={onDownloadHtml}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0A1642] transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Baixar HTML
          </button>

          <button
            type="button"
            onClick={onOpenAudit}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0A1642] px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#122463] whitespace-nowrap"
          >
            Auditoria ({findingsCount})
            <ArrowUpRight className="h-3.5 w-3.5 text-[#FFD700]" />
          </button>
        </div>
      </div>

      {activeHtmlFile && preflight.srcDoc ? (
        <div className="relative min-h-[460px] flex-1 overflow-hidden rounded-lg border border-slate-200 bg-white">
          <iframe
            ref={iframeRef}
            key={channelId}
            srcDoc={preflight.srcDoc}
            title={`Prévia ao vivo — ${activeHtmlFile.name}`}
            sandbox={SANDBOX_POLICY}
            onError={handleIframeError}
            onLoad={handleIframeLoad}
            className="absolute inset-0 h-full w-full border-0 bg-white"
          />
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Nenhum arquivo <code className="font-mono text-xs">.html</code> válido está carregado para pré-visualização. Use <strong>Carregar arquivos</strong> para abrir um protótipo HTML.
        </div>
      )}

      {logsOpen && (
        <section
          aria-label="Log de console do iframe espelhado na janela principal"
          className="rounded-lg border border-slate-200 bg-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 tabular-nums">
              <AlertTriangle
                className={`h-3.5 w-3.5 ${errorCount > 0 ? 'text-red-700' : 'text-slate-500'}`}
              />
              <span className="font-semibold text-[#0A1642]">
                Console do iframe (espelhado em window.console)
              </span>
              <span aria-hidden="true">·</span>
              <span>Erros: {errorCount}</span>
              <span aria-hidden="true">·</span>
              <span>Avisos: {warnCount}</span>
              <span aria-hidden="true">·</span>
              <span>Log/Debug: {infoCount}</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'errors', label: 'Erros' },
                    { id: 'warn', label: 'Avisos' },
                    { id: 'info', label: 'Log/Debug' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLogFilter(tab.id)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      logFilter === tab.id
                        ? 'bg-white text-[#0A1642] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {logs.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleCopyLogs}
                    className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#0A1642] transition-colors whitespace-nowrap"
                  >
                    {copiedLogs ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setLogs([])}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Limpar
                  </button>
                </>
              )}
            </div>
          </div>

          {visibleLogs.length === 0 ? (
            <div className="px-4 py-3 text-xs text-slate-500">
              Aguardando saídas de <code className="font-mono">console.log/info/warn/error/debug/assert/table/trace</code> ou exceções JS do arquivo <code className="font-mono">{activeHtmlFile?.name ?? 'HTML'}</code>. Toda mensagem capturada é espelhada automaticamente no console do navegador.
            </div>
          ) : (
            <ul className="max-h-40 divide-y divide-slate-200 overflow-y-auto font-mono text-xs">
              {visibleLogs.map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 px-4 py-2">
                  <span className="shrink-0 text-slate-400 tabular-nums">{entry.timestamp}</span>
                  <span
                    className={`shrink-0 font-semibold ${
                      entry.level === 'error' || entry.level === 'load'
                        ? 'text-red-700'
                        : entry.level === 'warn'
                          ? 'text-amber-700'
                          : entry.level === 'debug'
                            ? 'text-slate-500'
                            : 'text-[#0A1642]'
                    }`}
                  >
                    [{entry.origin}]
                  </span>
                  <span className="min-w-0 flex-1 break-words text-slate-800">
                    {entry.message}
                    {typeof entry.line === 'number' && (
                      <span className="ml-2 text-slate-500 tabular-nums">
                        (linha {entry.line}
                        {typeof entry.column === 'number' ? `:${entry.column}` : ''})
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
};
