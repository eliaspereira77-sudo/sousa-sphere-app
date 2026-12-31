import sousaSphereMasterHtml from '../master/sousa_sphere_v2_1_local.html?raw';
import jsIdentityGate from '../master/js/identity_gate.js?raw';
import cssTokens from '../master/css/sphere-tokens.css?raw';
import cssLayout from '../master/css/sphere-layout.css?raw';
import cssFeed from '../master/css/sphere-feed.css?raw';
import cssProfileShowcase from '../master/css/profile-showcase.css?raw';
import cssMessengerDock from '../master/css/sphere-messenger-dock.css?raw';
import cssSousaAds from '../master/css/sousa-ads.css?raw';
import cssMobile from '../master/css/sphere-mobile.css?raw';
import cssLegalCenter from '../master/css/legal-center.css?raw';
import cssAccountLifecycle from '../master/css/account-lifecycle.css?raw';
import cssAiAgentApi from '../master/css/ai-agent-api.css?raw';
import cssSousaMessengerPro from '../master/css/sousa-messenger-pro.css?raw';
import cssFamilyKinship from '../master/css/family-kinship.css?raw';
import cssBirthdayReminders from '../master/css/birthday-reminders.css?raw';
import cssTopCoverBanner from '../master/css/top-cover-banner.css?raw';
import cssPollsHashtags from '../master/css/polls-hashtags.css?raw';
import cssStoryCollections from '../master/css/story-collections.css?raw';
import cssSousaDossie from '../master/css/sousa-dossie.css?raw';
import cssSettingsRefined from '../master/css/settings-refined.css?raw';
import cssSpherePulse from '../master/css/sphere-pulse.css?raw';
import cssEnciclopediaViva from '../master/css/enciclopedia-viva.css?raw';
import cssSignupMultichannel from '../master/css/signup-multichannel.css?raw';
import cssVitrineSoberana from '../master/css/vitrine-soberana.css?raw';
import cssSessionRoleFilter from '../master/css/session-role-filter.css?raw';
import cssSocialMetrics from '../master/css/social-metrics.css?raw';
import cssUniversalShare from '../master/css/universal-share.css?raw';
import cssMarketplaceAds from '../master/css/marketplace-ads.css?raw';
import cssGuiaMetricas from '../master/css/guia-metricas.css?raw';
import cssSphereUxShell from '../master/css/sphere-ux-shell.css?raw';
import jsSphereScheduler from '../master/js/sphere-scheduler.js?raw';import jsWolverineHealer from '../master/js/wolverine-healer.js?raw';

import jsKimiK3Bridge from '../master/js/kimi-k3-bridge.js?raw';
import jsSousaDemandRouter from '../master/js/sousa-demand-router.js?raw';
import jsThemeEngine from '../master/js/theme-engine.js?raw';
import jsProfileEditor from '../master/js/profile-editor.js?raw';
import jsUxOnboarding from '../master/js/ux-onboarding.js?raw';
import jsFeedOptimistic from '../master/js/feed-optimistic.js?raw';
import jsMessengerUi from '../master/js/messenger-ui.js?raw';
import jsSousaAdsSim from '../master/js/sousa-ads-simulator.js?raw';
import jsSocialContactsSync from '../master/js/social-contacts-sync.js?raw';
import jsLegalCenter from '../master/js/legal-center.js?raw';
import jsGuestAndAccount from '../master/js/guest-and-account.js?raw';
import jsAiAgentApi from '../master/js/ai-agent-api.js?raw';
import jsSousaMessengerPro from '../master/js/sousa-messenger-pro.js?raw';
import jsSphereTopMapsPresence from '../master/js/sphere-top-maps-presence.js?raw';
import jsFamilyKinship from '../master/js/family-kinship.js?raw';
import jsBirthdayReminders from '../master/js/birthday-reminders.js?raw';
import jsTopCoverBanner from '../master/js/top-cover-banner.js?raw';
import jsPollsHashtags from '../master/js/polls-hashtags.js?raw';
import jsStoryStudio from '../master/js/story-studio.js?raw';
import jsVideoCollections from '../master/js/video-collections.js?raw';
import jsSousaDossie from '../master/js/sousa-dossie.js?raw';
import jsSettingsCenter from '../master/js/settings-center.js?raw';
import jsSpherePulse from '../master/js/sphere-pulse.js?raw';
import jsSphereSyncAgent from '../master/js/sphere-sync-agent.js?raw';
import jsEnciclopediaViva from '../master/js/enciclopedia-viva.js?raw';
import jsSignupDobCalendar from '../master/js/signup-dob-calendar.js?raw';
import jsSignupLocalStore from '../master/js/signup-local-store.js?raw';
import jsSignupMultichannel from '../master/js/signup-multichannel.js?raw';
let lojaPromise: Promise<string> | null = null;
if (typeof window !== 'undefined') window.addEventListener('message', (e) => { if (e.data?.type !== 'sousa:load-loja' || !e.source) return; lojaPromise ??= Promise.all([import('../core/marketplace-usb-bridge.js?raw'), import('../master/js/vitrine-soberana.js?raw')]).then(([a, b]) => a.default + ';' + b.default); void lojaPromise.then((code) => (e.source as Window).postMessage({ type: 'sousa:loja-code', code }, '*')); });
import jsSessionRoleFilter from '../master/js/session-role-filter.js?raw';
import jsSocialMetrics from '../master/js/social-metrics.js?raw';
import jsFollowersModal from '../master/js/followers-modal.js?raw';
import jsUniversalShare from '../master/js/universal-share.js?raw';
import jsHospitalitySsot from '../../shared/sousa_hospitality_ssot.js?raw';
import jsAnuncianteMetricas from '../master/js/anunciante-metricas.js?raw';
import jsSousaGuiaNavegacao from '../master/js/sousa-guia-navegacao.js?raw';
import jsMarketplaceClassificados from '../master/js/marketplace-classificados.js?raw';
import jsSousaAdsBoost from '../master/js/sousa-ads-boost.js?raw';
import jsSphereUxShell from '../master/js/sphere-ux-shell.js?raw';
import jsCommunityEventsB2b from '../master/js/community-events-b2b.js?raw';
import jsCommunityGroups from '../master/js/community-groups.js?raw';
import { AuditedFile } from '../types/audit';
import { detectExtension, detectLineEnding } from '../engine/auditor';

export interface AiDisclosureConfig {
  ruleCode: 'REGRA_0800';
  dataAttribute: string;
  badgeText: string;
  profileBadgeText: string;
  ariaLabel: string;
  noticeTitle: string;
  noticeBodyHumanAssisted: string;
  noticeBodyAiProfile: string;
}

/**
 * Especificação transparente de rotulagem de conteúdo gerado/assistido por IA
 * conforme a governança SOUSA 2.0 / Regra 0800 (alto contraste #0A1642 / #FFD700 / #FFF8D6).
 */
export const AI_CONTENT_DISCLOSURE_RULE_0800: AiDisclosureConfig = {
  ruleCode: 'REGRA_0800',
  dataAttribute: 'data-ai-disclosure="regra-0800"',
  badgeText: 'Conteúdo gerado por IA · Regra 0800',
  profileBadgeText: 'Perfil IA',
  ariaLabel: 'Conteúdo gerado ou assistido por Inteligência Artificial — Transparência Regra 0800',
  noticeTitle: 'Aviso IA (Regra 0800):',
  noticeBodyHumanAssisted:
    'Conteúdo declarado como gerado ou assistido por Inteligência Artificial.',
  noticeBodyAiProfile:
    'Publicado por Perfil de IA identificado com conteúdo gerado por Inteligência Artificial.',
};

const FALLBACK_AI_DISCLOSURE_STYLE = `<style data-ai-disclosure-style="regra-0800">.sc-ai-notice{display:flex;align-items:flex-start;gap:8px;background:#FFF8D6;color:#060E2B;border:1px solid #B58900;border-radius:10px;padding:8px 12px;margin-bottom:10px;font-size:0.78rem;line-height:1.4;}.sc-ai-notice strong{color:#0A1642;white-space:nowrap;}</style>`;

/**
 * Garante que o HTML mestre carregado mantenha a tag de aviso visualmente clara
 * e não ambígua para conteúdo gerado por IA (Regra 0800), sem duplicar o arquivo SSOT.
 */
export function ensureAiDisclosureMarkup(rawHtml: string): string { rawHtml = rawHtml.replace(/<head([^>]*)>/i, '<head$1><base href="' + import.meta.env.BASE_URL + '">');
  const hasDisclosureAttr =
    rawHtml.includes(AI_CONTENT_DISCLOSURE_RULE_0800.dataAttribute) ||
    /setAttribute\(\s*["']data-ai-disclosure["']\s*,\s*["']regra-0800["']\s*\)/.test(rawHtml);
  const hasNoticeStyle = /\.sc-ai-notice\b/.test(rawHtml);

  if (hasDisclosureAttr && hasNoticeStyle) {
    return rawHtml;
  }

  let refined = rawHtml;

  if (!hasNoticeStyle && /<\/head>/i.test(refined)) {
    refined = refined.replace(/<\/head>/i, `${FALLBACK_AI_DISCLOSURE_STYLE}\n</head>`);
  }

  if (!hasDisclosureAttr) {
    refined = refined.replace(
      /(badge\.textContent\s*=\s*)(["'])Conteúdo IA\2/g,
      `$1"${AI_CONTENT_DISCLOSURE_RULE_0800.badgeText}"; badge.setAttribute("data-ai-disclosure", "regra-0800"); badge.setAttribute("aria-label", "${AI_CONTENT_DISCLOSURE_RULE_0800.ariaLabel}")`
    );
  }

  return refined;
}

export function getAiDisclosureMetadata(isAiProfile: boolean, isAiContent: boolean) {
  const active = Boolean(isAiProfile || isAiContent);
  return {
    active,
    ruleCode: AI_CONTENT_DISCLOSURE_RULE_0800.ruleCode,
    badgeText: active ? AI_CONTENT_DISCLOSURE_RULE_0800.badgeText : null,
    profileBadgeText: isAiProfile ? AI_CONTENT_DISCLOSURE_RULE_0800.profileBadgeText : null,
    noticeTitle: active ? AI_CONTENT_DISCLOSURE_RULE_0800.noticeTitle : null,
    noticeBody: !active
      ? null
      : isAiProfile
        ? AI_CONTENT_DISCLOSURE_RULE_0800.noticeBodyAiProfile
        : AI_CONTENT_DISCLOSURE_RULE_0800.noticeBodyHumanAssisted,
  };
}

export const SOUSA_SPHERE_REFINED_HTML = ensureAiDisclosureMarkup(sousaSphereMasterHtml);

const jsPerfWaves = `(function(){if(window.__sousaPerf)return;window.__sousaPerf=1;var PAGE=8,shown=PAGE,loja=false;
function lazy(){document.querySelectorAll('img:not([loading])').forEach(function(i){i.loading='lazy';i.decoding='async'})}
function paginate(){var cards=[].slice.call(document.querySelectorAll('.sc-feed-list .sc-post-card'));cards.forEach(function(c,ix){c.style.display=ix<shown?'':'none'});var list=document.querySelector('.sc-feed-list');if(!list||cards.length<=shown||document.getElementById('sousa-more'))return;var b=document.createElement('button');b.id='sousa-more';b.textContent='Carregar mais';b.style.cssText='background:#0A1642;color:#FFD700;border:1px solid #FFD700;padding:10px 18px;border-radius:999px;cursor:pointer';b.onclick=function(){shown+=PAGE;b.remove();paginate();cache()};list.after(b)}
function cache(){try{var f=document.querySelector('.sc-feed-list');localStorage.setItem('sousa:cache:v1',JSON.stringify({t:Date.now(),feed:f?f.innerHTML.slice(0,120000):'',profile:((document.querySelector('[class*=profile]')||{}).textContent||'').slice(0,2000),connections:document.body.innerText.slice(0,4000)}))}catch(e){}}
window.SousaCache={get:function(){try{return JSON.parse(localStorage.getItem('sousa:cache:v1'))}catch(e){return null}},refresh:cache};
document.addEventListener('click',function(e){var el=e.target.closest&&e.target.closest('button,a');if(el&&/Classificados|loja/i.test(el.textContent||'')&&!loja){loja=true;parent.postMessage({type:'sousa:load-loja'},'*')}setTimeout(cache,800)},true);
window.addEventListener('message',function(e){if(e.data&&e.data.type==='sousa:loja-code'){var s=document.createElement('script');s.textContent=e.data.code;document.body.appendChild(s)}});
new MutationObserver(function(){lazy();paginate()}).observe(document.documentElement,{childList:true,subtree:true});lazy();paginate()})();`;
const MODULAR_ASSETS: Array<{ name: string; content: string }> = [
  { name: 'identity_gate.js', content: jsIdentityGate }, 
  { name: 'sphere-tokens.css', content: cssTokens },
  { name: 'sphere-layout.css', content: cssLayout },
  { name: 'sphere-feed.css', content: cssFeed },
  { name: 'profile-showcase.css', content: cssProfileShowcase },
  { name: 'sphere-messenger-dock.css', content: cssMessengerDock },
  { name: 'sousa-ads.css', content: cssSousaAds },
  { name: 'sphere-mobile.css', content: cssMobile },
  { name: 'legal-center.css', content: cssLegalCenter },
  { name: 'account-lifecycle.css', content: cssAccountLifecycle },
  { name: 'ai-agent-api.css', content: cssAiAgentApi },
  { name: 'sousa-messenger-pro.css', content: cssSousaMessengerPro },
  { name: 'family-kinship.css', content: cssFamilyKinship },
  { name: 'birthday-reminders.css', content: cssBirthdayReminders },
  { name: 'top-cover-banner.css', content: cssTopCoverBanner },
  { name: 'polls-hashtags.css', content: cssPollsHashtags },
  { name: 'story-collections.css', content: cssStoryCollections },
  { name: 'sousa-dossie.css', content: cssSousaDossie },
  { name: 'settings-refined.css', content: cssSettingsRefined },
  { name: 'sphere-pulse.css', content: cssSpherePulse },
  { name: 'enciclopedia-viva.css', content: cssEnciclopediaViva },
  { name: 'signup-multichannel.css', content: cssSignupMultichannel },
  { name: 'vitrine-soberana.css', content: cssVitrineSoberana },
  { name: 'session-role-filter.css', content: cssSessionRoleFilter },
  { name: 'social-metrics.css', content: cssSocialMetrics },
  { name: 'universal-share.css', content: cssUniversalShare },
  { name: 'marketplace-ads.css', content: cssMarketplaceAds },
  { name: 'guia-metricas.css', content: cssGuiaMetricas },
  { name: 'sphere-ux-shell.css', content: cssSphereUxShell },
  { name: 'sphere-scheduler.js', content: jsSphereScheduler },{ name: 'wolverine-healer.js', content: jsWolverineHealer },
  { name: 'kimi-k3-bridge.js', content: jsKimiK3Bridge },
  { name: 'sousa-demand-router.js', content: jsSousaDemandRouter },
  { name: 'theme-engine.js', content: jsThemeEngine },
  { name: 'profile-editor.js', content: jsProfileEditor },
  { name: 'ux-onboarding.js', content: jsUxOnboarding },
  { name: 'feed-optimistic.js', content: jsFeedOptimistic },
  { name: 'messenger-ui.js', content: jsMessengerUi },
  { name: 'sousa-ads-simulator.js', content: jsSousaAdsSim },
  { name: 'social-contacts-sync.js', content: jsSocialContactsSync },
  { name: 'legal-center.js', content: jsLegalCenter },
  { name: 'guest-and-account.js', content: jsGuestAndAccount },
  { name: 'ai-agent-api.js', content: jsAiAgentApi },
  { name: 'sousa-messenger-pro.js', content: jsSousaMessengerPro },
  { name: 'family-kinship.js', content: jsFamilyKinship },
  { name: 'birthday-reminders.js', content: jsBirthdayReminders },
  { name: 'top-cover-banner.js', content: jsTopCoverBanner },
  { name: 'polls-hashtags.js', content: jsPollsHashtags },
  { name: 'story-studio.js', content: jsStoryStudio },
  { name: 'video-collections.js', content: jsVideoCollections },
  { name: 'sousa-dossie.js', content: jsSousaDossie },
  { name: 'settings-center.js', content: jsSettingsCenter },
  { name: 'sphere-pulse.js', content: jsSpherePulse },
  { name: 'sphere-sync-agent.js', content: jsSphereSyncAgent },
  { name: 'enciclopedia-viva.js', content: jsEnciclopediaViva },
  { name: 'signup-dob-calendar.js', content: jsSignupDobCalendar },
  { name: 'signup-local-store.js', content: jsSignupLocalStore },
  { name: 'signup-multichannel.js', content: jsSignupMultichannel },
  { name: 'sphere-perf-waves.js', content: jsPerfWaves },
  { name: 'session-role-filter.js', content: jsSessionRoleFilter },
  { name: 'social-metrics.js', content: jsSocialMetrics },
  { name: 'followers-modal.js', content: jsFollowersModal }, { name: 'radar-sphere.js', content: jsRadarSphere }, { name: 'metrics_hub.js', content: jsMetricsHub }, { name: 'social-graph.js', content: jsSocialGraph }, { name: 'sousa-sphere-social-hub.js', content: jsSocialHub }, { name: 'people-search-share.js', content: jsPeopleSearchShare },
  { name: 'universal-share.js', content: jsUniversalShare },
  { name: 'sousa_hospitality_ssot.js', content: jsHospitalitySsot },
  { name: 'anunciante-metricas.js', content: jsAnuncianteMetricas },
  { name: 'sousa-guia-navegacao.js', content: jsSousaGuiaNavegacao },
  { name: 'marketplace-classificados.js', content: jsMarketplaceClassificados },
  { name: 'sousa-ads-boost.js', content: jsSousaAdsBoost },
  { name: 'sphere-ux-shell.js', content: jsSphereUxShell },
  { name: 'community-events-b2b.js', content: jsCommunityEventsB2b },
{ name: 'community-groups.js', content: jsCommunityGroups },
{ name: 'sphere-top-maps-presence.js', content: jsSphereTopMapsPresence },
];

function makeAuditedFile(id: string, name: string, content: string): AuditedFile {
  return {
    id,
    name,
    size: new Blob([content]).size,
    content,
    extension: detectExtension(name),
    hasUtf8Bom: content.startsWith('\uFEFF'),
    lineEnding: detectLineEnding(content),
    loadedAt: new Date().toLocaleTimeString('pt-BR'),
    source: 'paste',
  };
}

export function createLoadedSousaSphereFile(): AuditedFile {
  return makeAuditedFile(
    'sousa_sphere_v2_1_local.html-ssot',
    'sousa_sphere_v2_1_local.html',
    SOUSA_SPHERE_REFINED_HTML
  );
}

export function createLoadedSousaSphereProjectFiles(): AuditedFile[] {
  return [
    createLoadedSousaSphereFile(),
    ...MODULAR_ASSETS.map((asset) =>
      makeAuditedFile(`sousa-mod-${asset.name}`, asset.name, asset.content)
    ),
  ];
}

export function buildStandaloneSousaSphereHtml(
  rawHtml: string,
  projectFiles: AuditedFile[]
): string {
  const byName = new Map<string, AuditedFile>();
  for (const f of projectFiles) {
    const base = f.name.split('/').pop() || f.name;
    byName.set(base, f);
  }

  let bundled = rawHtml.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
    (fullTag, href: string) => {
      const base = href.split('?')[0].split('/').pop() || href;
      const match = byName.get(base);
      if (!match) return fullTag;
      return `<style data-inlined-from="${base}">\n${match.content}\n</style>`;
    }
  );

  bundled = bundled.replace(
    /<script\b[^>]*src=["']([^"']+)["'][^>]*><\/script>/gi,
    (fullTag, src: string) => {
      const base = src.split('?')[0].split('/').pop() || src;
      const match = byName.get(base);
      if (!match) return fullTag;
      const safeJs = match.content.replace(/<\/script/gi, '<\\/script');
      return `<script data-inlined-from="${base}">\n${safeJs}\n</script>`;
    }
  );

  bundled = bundled.replace(/<script[^>]+(?:marketplace-usb-bridge|vitrine-soberana)\.js[^>]*><\/script>/gi, ''); if (!bundled.includes('data-inlined-from="sousa-sphere-social-hub.js"')) bundled = bundled.replace(/<\/body>/i, '<script data-inlined-from="sousa-sphere-social-hub.js">' + jsSocialHub.replace(/<\/script/gi, '<\\/script') + '</' + 'script></body>');
  if (!bundled.includes('data-inlined-from="identity_gate.js"')) bundled = bundled.replace(/<head[^>]*>/i, (h) => h + '<script data-identity-gate>' + jsIdentityGate.replace(/<\/script/gi, '<\/script') + '<\/script>'); return bundled.replace(/<\/body>/i, '<script data-perf-waves>' + jsPerfWaves + '<\/script></body>'); // ?u= visitante, sem personificacao/login
}
import jsRadarSphere from '../master/js/radar-sphere.js?raw'; import jsMetricsHub from '../master/js/metrics_hub.js?raw';
import jsSocialGraph from '../master/js/social-graph.js?raw'; import jsSocialHub from '../master/js/sousa-sphere-social-hub.js?raw';
import jsPeopleSearchShare from '../master/js/people-search-share.js?raw';



