import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  Upload,
  ArrowUpRight,
  FileCode2,
  Download,
  CloudUpload,
  CheckCircle2,
  Trash2,
  LogOut,
  LogIn,
  Smartphone,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ActiveView, AuditedFile } from './types/audit';
import { autoCorrecaoWolverine, detectExtension, detectLineEnding, runProjectAudit } from './engine/auditor';
import {
  buildStandaloneSousaSphereHtml,
  createLoadedSousaSphereProjectFiles,
  SOUSA_SPHERE_REFINED_HTML,
} from './data/correctedSousaSphere';
import { LivePreviewFrame, type HostOutboundMessage } from './components/LivePreviewFrame';
import { GlobalFileSearchBar } from './components/GlobalFileSearchBar';
// ErrorBoundary: fonte unica na raiz (src/main.tsx); nao duplicar aqui.
import { OfflineIndicator, PWAInstallModal } from './components/PWAInstallModal';
import { SousaEmblem } from './components/SousaEmblem';
import type { SelectedMapLocation } from './components/SousaMapsModal';
import type { AuthFormSuccessPayload } from './components/SousaAuthModal';
import { SousaWelcomeScreen } from './components/SousaWelcomeScreen';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  clearCurrentLocalUser,
  readCurrentLocalUser,
  setCurrentLocalUser,
  type LocalPublicProfile,
} from './lib/signupLocalStore';

function isFounderEmail(raw: string | null | undefined): boolean {
  const s = (raw || '').trim().toLowerCase();
  if (s.length !== 24) return false;
  let fnv = 2166136261;
  let djb = 5381;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    fnv = Math.imul(fnv ^ c, 16777619) >>> 0;
    djb = ((((djb << 5) + djb) | 0) ^ c) >>> 0;
  }
  return fnv === 0xa4500d72 && djb === 0xecaa0f8e;
}

const Sidebar = lazy(() => import('./components/Sidebar').then((m) => ({ default: m.Sidebar })));
const UploadWorkspace = lazy(() =>
  import('./components/UploadWorkspace').then((m) => ({ default: m.UploadWorkspace }))
);
const FindingsList = lazy(() =>
  import('./components/FindingsList').then((m) => ({ default: m.FindingsList }))
);
const LocalBackendMatrix = lazy(() =>
  import('./components/LocalBackendMatrix').then((m) => ({ default: m.LocalBackendMatrix }))
);
const PreCommitChecklist = lazy(() =>
  import('./components/PreCommitChecklist').then((m) => ({ default: m.PreCommitChecklist }))
);
const SourceInspector = lazy(() =>
  import('./components/SourceInspector').then((m) => ({ default: m.SourceInspector }))
);
const SousaMapsModal = lazy(() =>
  import('./components/SousaMapsModal').then((m) => ({ default: m.SousaMapsModal }))
);
const SousaIAModal = lazy(() =>
  import('./components/SousaIAModal').then((m) => ({ default: m.SousaIAModal }))
);
const SousaAuthModal = lazy(() =>
  import('./components/SousaAuthModal').then((m) => ({ default: m.SousaAuthModal }))
);
import { signInWithGoogle, signOutUser, subscribeToAuth } from './lib/firebase';
import {
  deleteAuditSnapshot,
  deleteUserProfileFromFirestore,
  resolveAuditSnapshot,
  saveAuditSnapshot,
  saveUserProfileToFirestore,
  subscribeUserAuditRuns,
  subscribeUserProfile,
  syncUserProfile,
  type SavedAuditRun,
  type UserProfileRecord,
} from './lib/auditStore';
import { syncApprovedBoostToFirestore } from './lib/sousaAdsStore';
import {
  applySocialConnectionMutation,
  fetchUserSocialConnections, registerPublicProfile, syncFollowNotification, subscribeFollowNotifications, subscribeUserSocialConnections, fetchRealMetrics, readPendingProfileHandle, clearPendingProfileHandle, openPublicProfileOverlay, searchPublicProfiles, markFollowNotificationsRead,
  type SocialConnectionMutation,
} from './lib/followStore';
import { fetchRadarRecommendations, startPresenceHeartbeat, subscribeNotifications, markNotificationsRead, syncContactsToCloud, matchContactsOnSphere, buildInviteLink } from './lib/socialDiscovery';
import { profileMetrics as __socialMetrics } from './lib/socialGraph'; void __socialMetrics('eliaspereira77');
import { subscribeCloudFeed, publishCloudPost, reactToPost, commentOnPost } from './lib/feedCloud';
import { safeLocalGet, safeLocalRemove, safeLocalSet, safeSessionRemove } from './lib/safeStorage';

const VIEW_LABELS: Record<ActiveView, string> = {
  preview: 'SOUSA Sphere (Prévia ao vivo)',
  overview: 'Resumo da auditoria',
  dna_shield: 'DNA e Blindagem (Sousa 2.0)',
  duplications: 'Duplicações e redundâncias',
  security: 'LGPD e segurança',
  encoding: 'UTF-8 e Mojibake',
  local_vs_backend: 'Local vs. backend (Regra 0800)',
  precommit: 'Checklist pré-commit',
  source: 'Código-fonte',
};

async function readBrowserFile(file: File): Promise<AuditedFile> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const hasUtf8Bom =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const content = decoder.decode(bytes);

  return {
    id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    size: file.size,
    content,
    extension: detectExtension(file.name),
    hasUtf8Bom,
    lineEnding: detectLineEnding(content),
    loadedAt: new Date().toLocaleTimeString('pt-BR'),
    source: 'upload',
  };
}

function AuditorApp() {
  const initialFiles = useMemo(() => createLoadedSousaSphereProjectFiles(), []);
  const [files, setFiles] = useState<AuditedFile[]>(initialFiles);
  const [activeView, setActiveView] = useState<ActiveView>('preview');
  const [showAuditorShell, setShowAuditorShell] = useState(false);
  const isLocalPreviewHost =
    import.meta.env.DEV ||
    (typeof window !== 'undefined' &&
      /^(?:localhost|127\.0\.0\.1)$/i.test(window.location.hostname));
  const [iframeIsFounder, setIframeIsFounder] = useState(isLocalPreviewHost);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [mapsModalOpen, setMapsModalOpen] = useState(false);
  const [iaModalOpen, setIaModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalInitialTab, setAuthModalInitialTab] = useState<'signup' | 'login'>('signup');
  const [gmpQuotaReached, setGmpQuotaReached] = useState(false);
  const [outboundMessage, setOutboundMessage] = useState<HostOutboundMessage | null>(null);
  const pwa = usePWAInstall();
  const [selectedFileId, setSelectedFileId] = useState<string | null>(initialFiles[0]?.id ?? null);
  const [highlightedLine, setHighlightedLine] = useState<number | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [sourceSearchTerm, setSourceSearchTerm] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [localSessionUser, setLocalSessionUser] = useState<LocalPublicProfile | null>(() =>
    readCurrentLocalUser()
  );
  const pendingAuthSyncRef = useRef<AuthFormSuccessPayload | null>(null);
  const [cloudProfile, setCloudProfile] = useState<UserProfileRecord | null>(null);
  const [savedRuns, setSavedRuns] = useState<SavedAuditRun[]>([]);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [snapshotNotes, setSnapshotNotes] = useState('');
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [wolverineNotice, setWolverineNotice] = useState<string | null>(null);
  const OFFICIAL_PROFILE_AVATAR = `${import.meta.env.BASE_URL}assets/aistudio/foto_de_perfil_3aa38756.jpg`;
  const [localUserPhoto, setLocalUserPhoto] = useState<string>(() => {
    const saved =
      safeLocalGet('sousa_ia_chat_avatar_v1') ||
      safeLocalGet('sousa_sphere_avatar_backup_v1') ||
      '';
    const normalized = saved.trim();
    if (!normalized || /elias_sousa_ia_avatar\.(?:webp|jpg|png)/i.test(normalized)) {
      safeLocalRemove('sousa_ia_chat_avatar_v1');
      safeLocalRemove('sousa_sphere_avatar_backup_v1');
      return OFFICIAL_PROFILE_AVATAR;
    }
    return normalized;
  });

  const lastSyncedPhotoRef = useRef<string>(localUserPhoto);

  useEffect(() => {
    let active = true;
    const syncPhotoFromServer = (fromRemoteEvent = false) => {
      fetch('/api/sync-agent/profile', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || !data?.ok) return;
          const synced = String(data?.profile?.photoUrl || '').trim();
          if (synced && !/elias_sousa_ia_avatar\.(?:webp|jpg|png)/i.test(synced)) {
            const changed = synced !== lastSyncedPhotoRef.current;
            lastSyncedPhotoRef.current = synced;
            setLocalUserPhoto(synced);
            safeLocalSet('sousa_ia_chat_avatar_v1', synced);
            safeLocalSet('sousa_sphere_avatar_backup_v1', synced);
            if (changed || !fromRemoteEvent) {
              setOutboundMessage({
                id: Date.now(),
                type: 'ia-photo-updated',
                payload: { photoUrl: synced },
              });
              return;
            }
          }
          if (fromRemoteEvent) {
            setOutboundMessage({
              id: Date.now(),
              type: 'sync-agent-remote-update',
              payload: {},
            });
          }
        })
        .catch(() => {
          // keep current state
        });
    };

    syncPhotoFromServer(false);

    let es: EventSource | null = null;
    if (typeof EventSource === 'function') {
      try {
        es = new EventSource('/api/sync-agent/stream');
        es.addEventListener('sync-update', () => {
          if (!active) return;
          syncPhotoFromServer(true);
        });
      } catch {
        // noop
      }
    }

    const onFocus = () => syncPhotoFromServer(false);
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      if (es) es.close();
    };
  }, []);
  const hiddenFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleQuota = () => setGmpQuotaReached(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  useEffect(() => {
    const unsubAuth = subscribeToAuth((user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        void syncUserProfile(user).catch((err) => {
          console.error('[SOUSA SPHERE · ProfileSync]', err);
        });
      } else {
        setCloudProfile(null);
        setSavedRuns([]);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!authReady || !authUser) {
      setSavedRuns([]);
      setCloudProfile(null);
      return;
    }
    const unsubRuns = subscribeUserAuditRuns(
      authUser.uid,
      (runs) => setSavedRuns(runs),
      (err) => {
        setCloudNotice(
          err.message.includes('Quota exceeded')
            ? 'Cota diária gratuita atingida; ela será renovada amanhã.'
            : 'Não foi possível carregar o histórico salvo na nuvem.'
        );
      }
    );
    const unsubProfile = subscribeUserProfile(
      authUser.uid,
      (profile) => {
        setCloudProfile(profile);
        const resolvedRealPhoto = (profile?.photoUrl || authUser.photoURL || '').trim();
        if (resolvedRealPhoto && !/elias_sousa_ia_avatar\.(?:webp|jpg|png)/i.test(resolvedRealPhoto)) {
          const changed = resolvedRealPhoto !== lastSyncedPhotoRef.current;
          lastSyncedPhotoRef.current = resolvedRealPhoto;
          setLocalUserPhoto(resolvedRealPhoto);
          safeLocalSet('sousa_ia_chat_avatar_v1', resolvedRealPhoto);
          safeLocalSet('sousa_sphere_avatar_backup_v1', resolvedRealPhoto);
          if (changed) {
            void fetch('/api/sync-agent/profile', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Sousa-Client': 'sousa-sphere-web',
              },
              body: JSON.stringify({ photoUrl: resolvedRealPhoto, deviceId: 'firestore-sync' }),
            }).catch(() => {});
          }
        }
        if (profile) {
          setOutboundMessage({
            id: Date.now(),
            type: 'profile-firestore-synced',
            payload: {
              ...profile,
              photoUrl: resolvedRealPhoto,
              savedToCloud: true,
              hydrated: true,
            },
          });
        }
      },
      (err) => {
        console.error('[SOUSA SPHERE · ProfileSubscribe]', err);
      }
    );
    let adsEs: EventSource | null = null;
    if (true && typeof EventSource === 'function') {
      try {
        adsEs = new EventSource('/api/sousa-ads/stream');
        adsEs.addEventListener('boost-approved', (ev) => {
          try {
            const raw = JSON.parse((ev as MessageEvent).data || '{}') as { boost?: Record<string, unknown> } & Record<string, unknown>;
            const payload = (raw.boost && typeof raw.boost === 'object' ? raw.boost : raw) as Record<string, unknown>;
            if (payload.intentId && payload.listingId && payload.status === 'approved') {
              void syncApprovedBoostToFirestore(authUser, {
                intentId: String(payload.intentId),
                listingId: String(payload.listingId),
                title: String(payload.title || 'Anúncio SOUSA Sphere'),
                planDays: Number(payload.planDays) || 1,
                status: 'approved',
                paymentId: String(payload.paymentId || ''),
                boostStartedAt: String(payload.boostStartedAt || ''),
                boostExpiresAt: String(payload.boostExpiresAt || ''),
              }).catch(() => {});
            }
          } catch {
            // noop
          }
        });
      } catch {
        // noop
      }
    }
    return () => {
      unsubRuns();
      unsubProfile();
      if (adsEs) adsEs.close();
    };
  }, [authReady, authUser]);

  const isVerifiedFounderAuth = Boolean(
    authUser && true && isFounderEmail(authUser.email)
  );
  const isFounderHost =
    iframeIsFounder &&
    (isVerifiedFounderAuth ||
      (!authUser && !localSessionUser && isLocalPreviewHost));

  useEffect(() => {
    if (!isFounderHost && showAuditorShell) {
      setShowAuditorShell(false);
      setActiveView('preview');
    }
  }, [isFounderHost, showAuditorShell]);

  const activeHtmlFile = useMemo(() => {
    const selected = files.find((f) => f.id === selectedFileId && f.extension === 'html');
    if (selected) return selected;
    return files.find((f) => f.extension === 'html') ?? null;
  }, [files, selectedFileId]);

  const handleDownloadRefinedHtml = () => {
    const rawHtml = activeHtmlFile?.content ?? SOUSA_SPHERE_REFINED_HTML;
    const htmlContent = buildStandaloneSousaSphereHtml(rawHtml, files);
    const fileName = activeHtmlFile?.name ?? 'sousa_sphere_v2_1_local.html';
    const blob = new Blob([htmlContent], {
      type: 'text/html;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shouldRunAudit = showAuditorShell || activeView !== 'preview';
  const report = useMemo(() => {
    if (!shouldRunAudit || files.length === 0) return null;
    return runProjectAudit(files);
  }, [shouldRunAudit, files]);

  const handleRunWolverineAutoFix = () => {
    let totalFixes = 0;
    let touchedFiles = 0;
    setFiles((prev) =>
      prev.map((file) => {
        const res = autoCorrecaoWolverine(file.content, file.name);
        if (!res.changed) return file;
        touchedFiles += 1;
        totalFixes += res.totalFixes;
        return {
          ...file,
          content: res.correctedContent,
          hasUtf8Bom: res.correctedContent.startsWith('\uFEFF'),
          lineEnding: detectLineEnding(res.correctedContent),
          size: res.correctedContent.length,
        };
      })
    );
    setWolverineNotice(
      totalFixes > 0
        ? `Autocorreção Wolverine aplicada: ${totalFixes} padrão(ões) corrigido(s) em ${touchedFiles} arquivo(s) antes da auditoria.`
        : 'Autocorreção Wolverine executada: nenhum padrão de risco (staging URL, chave exposta, PII ou Mojibake) encontrado.'
    );
  };

  const handleFilesSelected = async (fileList: FileList) => {
    const loaded: AuditedFile[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList.item(i);
      if (f) {
        loaded.push(await readBrowserFile(f));
      }
    }
    if (loaded.length === 0) return;

    setFiles((prev) => {
      const next = [...prev];
      for (const incoming of loaded) {
        const existingIdx = next.findIndex((item) => item.name === incoming.name);
        if (existingIdx >= 0) {
          next[existingIdx] = incoming;
        } else {
          next.push(incoming);
        }
      }
      return next;
    });
    setSelectedFileId(loaded[0].id);
    setHighlightedLine(null);
    setActiveView('overview');
  };

  const handlePasteCode = (fileName: string, content: string) => {
    const hasUtf8Bom = content.startsWith('\uFEFF');
    const pasted: AuditedFile = {
      id: `${fileName}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: fileName,
      size: new Blob([content]).size,
      content,
      extension: detectExtension(fileName),
      hasUtf8Bom,
      lineEnding: detectLineEnding(content),
      loadedAt: new Date().toLocaleTimeString('pt-BR'),
      source: 'paste',
    };

    setFiles((prev) => {
      const existingIdx = prev.findIndex((item) => item.name === pasted.name);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = pasted;
        return copy;
      }
      return [...prev, pasted];
    });
    setSelectedFileId(pasted.id);
    setHighlightedLine(null);
    setActiveView('overview');
  };

  const handleRemoveFile = (fileId: string) => {
    setFiles((prev) => {
      const next = prev.filter((f) => f.id !== fileId);
      if (selectedFileId === fileId) {
        setSelectedFileId(next[0]?.id ?? null);
      }
      if (next.length === 0) {
        setActiveView('overview');
      }
      return next;
    });
  };

  const handleClearAll = () => {
    setFiles([]);
    setSelectedFileId(null);
    setHighlightedLine(null);
    setActiveView('overview');
  };

  const handleJumpToLine = (fileId: string, line: number) => {
    setSelectedFileId(fileId);
    setHighlightedLine(line);
    setActiveView('source');
  };

  const handleJumpToSearchMatch = (fileId: string, line: number, term: string) => {
    setShowAuditorShell(true);
    setSelectedFileId(fileId);
    setHighlightedLine(line);
    setSourceSearchTerm(term);
    setActiveView('source');
  };

  const handleRequestInstall = () => {
    setInstallModalOpen(true);
  };

  const dispatchToIframe = (
    type: HostOutboundMessage['type'],
    payload: Record<string, unknown>
  ) => {
    setOutboundMessage({ id: Date.now(), type, payload });
  };

  const handleShareMapLocation = (loc: SelectedMapLocation) => {
    dispatchToIframe('share-map-location', {
      name: loc.name,
      address: loc.address,
      lat: loc.position.lat,
      lng: loc.position.lng,
    });
  };

  const handleSendIADraftToFeed = (text: string) => {
    dispatchToIframe('ia-draft-feed', { text });
  };

  const handleSendIADraftToMessenger = (text: string) => {
    dispatchToIframe('ia-draft-messenger', { text });
  };

  const handleShowOnScreen = (target: string) => {
    dispatchToIframe('guia-mostrar-na-tela', { target });
  };

  const handleSyncAdsBoostFirestore = (payload: Record<string, unknown>) => {
    if (!authUser || !true) return;
    const intentId = String(payload.intentId || '').trim();
    const listingId = String(payload.listingId || '').trim();
    if (!intentId || !listingId) return;
    const planDays = Number(payload.planDays) || 1;
    const rawStatus = String(payload.status || 'awaiting_pix');
    void syncApprovedBoostToFirestore(authUser, {
      intentId,
      listingId,
      title: String(payload.title || 'Anúncio SOUSA Sphere'),
      planDays,
      status: rawStatus,
      paymentId: String(payload.paymentId || ''),
      boostStartedAt: String(payload.boostStartedAt || ''),
      boostExpiresAt: String(payload.boostExpiresAt || ''),
    }).catch((err) => {
      console.error('[SOUSA SPHERE · AdsBoostSync]', err);
    });
  };

  const handleSyncSocialConnection = (payload: Record<string, unknown>) => {
    if (!authUser) return;
    const targetId = String(payload.targetId || '').trim();
    if (!targetId) return;
    const mutation: SocialConnectionMutation = {
      action: payload.action === 'delete' ? 'delete' : 'upsert',
      profileKind: payload.profileKind === 'page' ? 'page' : 'personal',
      relation: payload.relation === 'follower' ? 'follower' : 'following',
      targetId,
      displayName: String(payload.displayName || targetId),
      handle: String(payload.handle || ''),
      subtitle: String(payload.subtitle || ''),
      accountKind: payload.accountKind === 'page' ? 'page' : 'personal',
    };
    void applySocialConnectionMutation(authUser, mutation).then(async () => { if (mutation.relation === 'following') { const local: any = localSessionUser || {}; await syncFollowNotification(mutation.targetId, { uid: authUser.uid, displayName: local.fullName || local.name || authUser.displayName || 'Membro SOUSA Sphere', handle: isFounderEmail(authUser.email) ? '@eliaspereira77' : (local.handle || local.username || ''), photoURL: authUser.photoURL || '', email: authUser.email || '' }, mutation.action === 'upsert'); } }).catch((err) => {
      console.error('[SOUSA SPHERE · SocialConnectionSync]', err);
    });
  };

  const handleUpdateUserPhoto = (photoUrl: string) => {
    const clean = photoUrl.trim();
    if (!clean || /elias_sousa_ia_avatar\.(?:webp|jpg|png)/i.test(clean)) return;
    lastSyncedPhotoRef.current = clean;
    setLocalUserPhoto(clean);
    safeLocalSet('sousa_ia_chat_avatar_v1', clean);
    safeLocalSet('sousa_sphere_avatar_backup_v1', clean);
    dispatchToIframe('ia-photo-updated', { photoUrl: clean });
    void fetch('/api/sync-agent/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sousa-Client': 'sousa-sphere-web',
      },
      body: JSON.stringify({ photoUrl: clean, deviceId: 'host-shell' }),
    }).catch(() => {
      // local mirror remains intact
    });
    if (authUser && true) {
      void saveUserProfileToFirestore(authUser, {
        ...(cloudProfile || {}),
        photoUrl: clean,
      }).then((saved) => setCloudProfile(saved)).catch(() => {});
    }
  };

  const handleIframePhotoUpdated = (photoUrl: string) => {
    const clean = photoUrl.trim();
    if (!clean || /elias_sousa_ia_avatar\.(?:webp|jpg|png)/i.test(clean)) return;
    const changed = clean !== lastSyncedPhotoRef.current;
    lastSyncedPhotoRef.current = clean;
    setLocalUserPhoto(clean);
    safeLocalSet('sousa_ia_chat_avatar_v1', clean);
    safeLocalSet('sousa_sphere_avatar_backup_v1', clean);
    if (!changed) return;
    void fetch('/api/sync-agent/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sousa-Client': 'sousa-sphere-web',
      },
      body: JSON.stringify({ photoUrl: clean, deviceId: 'iframe-upload' }),
    }).catch(() => {});
    if (authUser && true) {
      void saveUserProfileToFirestore(authUser, {
        ...(cloudProfile || {}),
        photoUrl: clean,
      })
        .then((saved) => setCloudProfile(saved))
        .catch(() => {});
    }
  };

  const handleAuthModalComplete = (payload: AuthFormSuccessPayload) => {
    const existingLocal = readCurrentLocalUser();
    const activeLocal: LocalPublicProfile = existingLocal && existingLocal.fullName === payload.name
      ? existingLocal
      : {
          id: existingLocal?.id || `session-${Date.now().toString(36)}`,
          fullName: payload.name,
          username: existingLocal?.username || `@${payload.name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18) || 'membro'}`,
          email: payload.emailOrPhone.includes('@') ? payload.emailOrPhone.trim().toLowerCase() : existingLocal?.email || '',
          recoveryEmail: payload.recoveryEmail || existingLocal?.recoveryEmail || '',
          phone: !payload.emailOrPhone.includes('@') ? payload.emailOrPhone.trim() : existingLocal?.phone || '',
          whatsapp: existingLocal?.whatsapp || '',
          sameWhatsapp: existingLocal?.sameWhatsapp ?? true,
          birthDateIso: payload.birthDateIso || existingLocal?.birthDateIso || '',
          age: existingLocal?.age || 0,
          gender: existingLocal?.gender || '',
          city: payload.city || existingLocal?.city || 'Comunidade Global',
          profileMode: payload.profileMode,
          termos_aceitos: true,
          versao_termos: payload.versao_termos,
          data_aceite_utc: payload.data_aceite_utc,
          createdAt: existingLocal?.createdAt || payload.data_aceite_utc,
          updatedAt: new Date().toISOString(),
          source: 'localStorage',
        };
    setCurrentLocalUser(activeLocal);
    setLocalSessionUser(activeLocal);
    setAuthModalOpen(false);
    pendingAuthSyncRef.current = payload;
    dispatchToIframe('auth-profile-synced', { ...payload });
  };

  const handleRequestProfileHydration = () => {
    if (pendingAuthSyncRef.current) {
      const pending = pendingAuthSyncRef.current;
      pendingAuthSyncRef.current = null;
      dispatchToIframe('auth-profile-synced', { ...pending });
      if (authUser && true) {
        void fetchUserSocialConnections(authUser.uid)
          .then((records) => {
            dispatchToIframe('social-connections-hydrated', { records });
          })
          .catch(() => {});
      }
      return;
    }
    if (localSessionUser && !authUser) {
      dispatchToIframe('auth-profile-synced', {
        name: localSessionUser.fullName,
        emailOrPhone: localSessionUser.email || localSessionUser.phone,
        recoveryEmail: localSessionUser.recoveryEmail || undefined,
        city: localSessionUser.city || 'Comunidade Global',
        profileMode: localSessionUser.profileMode,
        provider: 'Conta Local',
        termos_aceitos: true,
        versao_termos: localSessionUser.versao_termos,
        data_aceite_utc: localSessionUser.data_aceite_utc,
        termos_versao: localSessionUser.versao_termos,
        termos_aceito_em: localSessionUser.data_aceite_utc,
        birthDateIso: localSessionUser.birthDateIso || undefined,
      });
      return;
    }
    if (!authUser && !isLocalPreviewHost) {
      return;
    }
    const bestPhoto = (cloudProfile?.photoUrl || localUserPhoto || authUser?.photoURL || '').trim();
    if (cloudProfile) {
      dispatchToIframe('profile-firestore-synced', {
        ...cloudProfile,
        photoUrl: bestPhoto,
        savedToCloud: true,
        hydrated: true,
      });
    } else if (authUser) {
      dispatchToIframe('profile-firestore-synced', {
        uid: authUser.uid,
        displayName: authUser.displayName || '',
        email: authUser.email || '',
        photoUrl: bestPhoto,
        savedToCloud: true,
        hydrated: true,
      });
    } else if (bestPhoto) {
      dispatchToIframe('ia-photo-updated', { photoUrl: bestPhoto });
    }
    if (authUser && true) {
      void fetchUserSocialConnections(authUser.uid)
        .then((records) => {
          dispatchToIframe('social-connections-hydrated', { records });
        })
        .catch(() => {});
    }
  };

  useEffect(() => { if (!authUser?.uid) return; const uid = authUser.uid; const pushMetrics = () => { void fetchRealMetrics(uid).then((m) => { if (m) dispatchToIframe('metrics-data', m); }); }; const offC = subscribeUserSocialConnections(uid, (records) => { dispatchToIframe('social-connections-hydrated', { records }); pushMetrics(); }); const offN = subscribeFollowNotifications(uid, (items) => { dispatchToIframe('sousa-social-hub-data', { currentUser: { id: uid }, notifications: items.filter((n: any) => n.recipientId === uid), requests: [] }); dispatchToIframe('notifications-data', { items, unread: items.filter((i: any) => !i.read).length }); pushMetrics(); }); pushMetrics(); return () => { offC(); offN(); }; }, [authUser?.uid]); const handleSaveProfileFirestore = async (payload: Record<string, unknown>) => {
    if (!authUser || !true) {
      dispatchToIframe('profile-firestore-error', {
        reason: 'auth-required',
        message: 'Alterações aplicadas localmente. Entre com sua conta Google para salvar no Firestore.',
      });
      return;
    }
    try {
      const saved = await saveUserProfileToFirestore(authUser, {
        displayName: String(payload.displayName || ''),
        username: String(payload.username || ''),
        bio: String(payload.bio || ''),
        city: String(payload.city || ''),
        website: String(payload.website || ''),
        profileMode:
          payload.profileMode === 'human' || payload.profileMode === 'ai'
            ? payload.profileMode
            : 'hybrid',
        accountKind: payload.accountKind === 'page' ? 'page' : 'personal',
        photoUrl: String(payload.photoUrl || ''),
      });
      setCloudProfile(saved);
      dispatchToIframe('profile-firestore-synced', {
        ...saved,
        savedToCloud: true,
        hydrated: false,
      });
    } catch (err) {
      dispatchToIframe('profile-firestore-error', {
        reason: 'write-failed',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível salvar o perfil no Firestore agora.',
      });
    }
  };

  const handleSignOutSession = async () => {
    try {
      clearCurrentLocalUser();
      safeSessionRemove('sousa_sphere_signup_verified_v1');
      safeLocalRemove('sousa_sphere_guest_mode_v1');
      setLocalSessionUser(null);
      pendingAuthSyncRef.current = null;
      setIframeIsFounder(false);
      setShowAuditorShell(false);
      setActiveView('preview');
      if (authUser) {
        await signOutUser();
        setCloudProfile(null);
        setSavedRuns([]);
      }
    } catch (err) {
      console.error('[SOUSA SPHERE · SignOutSession]', err);
    }
  };

  const handleCloseUserAccount = async () => {
    try {
      clearCurrentLocalUser();
      setLocalSessionUser(null);
      pendingAuthSyncRef.current = null;
      if (authUser) {
        if (true) {
          await deleteUserProfileFromFirestore(authUser).catch((err) => {
            console.error('[SOUSA SPHERE · CloseAccountFirestore]', err);
          });
        }
        await signOutUser();
        setCloudProfile(null);
        setSavedRuns([]);
      }
      dispatchToIframe('account-closed-cloud', {
        message: 'Conta encerrada com segurança (LGPD Art. 18): dados locais e sessão na nuvem removidos.',
      });
    } catch (err) {
      console.error('[SOUSA SPHERE · CloseAccount]', err);
      dispatchToIframe('account-closed-cloud', {
        message: 'Dados locais removidos. Caso deseje exclusão adicional na nuvem, contate contato@sousasphere.com.',
      });
    }
  };

  const gmpQuotaBanner = gmpQuotaReached ? (
    <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-amber-950 underline hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  const sharedModals = (
    <>
      <Suspense fallback={null}>
        {installModalOpen && (
          <PWAInstallModal
            open={installModalOpen}
            onClose={() => setInstallModalOpen(false)}
            isInstallable={pwa.isInstallable}
            isInstalled={pwa.isInstalled}
            isIOS={pwa.isIOS}
            isAndroid={pwa.isAndroid}
            onTriggerNativeInstall={pwa.install}
          />
        )}
        {mapsModalOpen && (
          <SousaMapsModal
            open={mapsModalOpen}
            onClose={() => setMapsModalOpen(false)}
            onShareLocation={handleShareMapLocation}
          />
        )}
        {iaModalOpen && (
          <SousaIAModal
            open={iaModalOpen}
            onClose={() => setIaModalOpen(false)}
            userName={authUser?.displayName || localSessionUser?.fullName || ''}
            userPhotoUrl={localUserPhoto || cloudProfile?.photoUrl || authUser?.photoURL || ''}
            onUpdateUserPhoto={handleUpdateUserPhoto}
            onSendToFeed={handleSendIADraftToFeed}
            onSendToMessenger={handleSendIADraftToMessenger}
            onShowOnScreen={handleShowOnScreen}
          />
        )}
        {authModalOpen && (
          <SousaAuthModal
            open={authModalOpen}
            initialTab={authModalInitialTab}
            onClose={() => setAuthModalOpen(false)}
            authUser={authUser}
            onAuthComplete={handleAuthModalComplete}
          />
        )}
      </Suspense>
      <OfflineIndicator />
    </>
  );

  const isAuthenticated = Boolean(authUser) || (!authReady && Boolean(localSessionUser));   const pendingProfileOpenedRef = useRef(false);   const seenFollowNotificationsRef = useRef<Set<string>>(new Set());   useEffect(() => { readPendingProfileHandle(); }, []);   useEffect(() => {     if (!authUser) return;     const local: any = localSessionUser || {};     const founder = isFounderEmail(authUser.email);     const actor = { uid: authUser.uid, displayName: founder ? 'Elias Pereira de Sousa' : (local.fullName || local.name || authUser.displayName || 'Membro SOUSA Sphere'), handle: founder ? '@eliaspereira77' : (local.handle || local.username || ('@' + String(authUser.email || 'membro').split('@')[0])), photoURL: authUser.photoURL || local.photoURL || '', email: authUser.email || local.email || '' };     void registerPublicProfile(actor); (window as any).__sousaActor = actor; const stopPresence = startPresenceHeartbeat(authUser.uid); const unsubFeed = subscribeCloudFeed((posts) => sendToMaster({ type: 'cloud-feed', posts }));     const unsub = subscribeNotifications(authUser.uid, (items: any[]) => { const n = (items || []).find((i: any) => i && !i.read && !seenFollowNotificationsRef.current.has(String(i.id || i.actorUid || ''))); if (n) { seenFollowNotificationsRef.current.add(String(n.id || n.actorUid || '')); showToast(String(n.message || n.text || ((n.actorName || 'Alguém') + ' começou a seguir você'))); } });     return () => { try { (unsub as any)?.(); (unsubFeed as any)?.(); stopPresence?.(); } catch {} };   }, [authUser, localSessionUser]);   useEffect(() => {     if (!isAuthenticated || pendingProfileOpenedRef.current) return;     const handle = readPendingProfileHandle();     if (!handle) return;     pendingProfileOpenedRef.current = true;     clearPendingProfileHandle();     const local: any = localSessionUser || {};     const actor = authUser ? { uid: authUser.uid, displayName: local.fullName || local.name || authUser.displayName || 'Membro SOUSA Sphere', handle: isFounderEmail(authUser.email) ? '@eliaspereira77' : (local.handle || local.username || ''), photoURL: authUser.photoURL || '', email: authUser.email || '' } : (local.email || local.name ? { uid: String(local.id || local.email || 'local'), displayName: local.name || 'Membro SOUSA Sphere', handle: local.handle || local.username || '', photoURL: '', email: local.email || '' } : null);     const timer = window.setTimeout(() => { void openPublicProfileOverlay({ handle, actor, onFollowMutation: (mutation) => { void handleSyncSocialConnection(mutation); } }); }, 600);     return () => window.clearTimeout(timer);   }, [isAuthenticated, authUser, localSessionUser]);   useEffect(() => {     const onMessage = async (event: MessageEvent) => {       const data: any = event.data;       if (!data || data.type !== 'search-people') return;       const profiles = await searchPublicProfiles(String(data.query || ''));       const frame = document.querySelector('iframe');       frame?.contentWindow?.postMessage({ type: 'people-search-results', query: data.query || '', profiles }, window.location.origin);     };     window.addEventListener('message', (ev: MessageEvent) => { const d: any = ev.data || {}; if (ev.origin === window.location.origin && d.type === 'sousa-social-hub-action' && authUser?.uid && d.currentUserId === authUser.uid) { if (d.action === 'MARK_READ' && d.payload?.id) void markNotificationsRead(authUser.uid, [String(d.payload.id)]); else if (d.action === 'MARK_ALL_READ') void markNotificationsRead(authUser.uid, Array.isArray(d.payload?.ids) ? d.payload.ids.map(String) : []); } }); window.addEventListener('message', onMessage);     const shareTimer = window.setInterval(() => { try { const frame = document.querySelector('iframe') as HTMLIFrameElement | null; const doc = frame?.contentDocument; if (!doc) return; const old = doc.getElementById('btnShareMyProfileHost'); if (old && old.getBoundingClientRect().width > 0) return; if (old) old.remove(); const btns = Array.from(doc.querySelectorAll('button')); const edit = btns.filter((b) => (b.textContent || '').includes('Editar Perfil') && b.getBoundingClientRect().width > 0).pop(); if (!edit || !edit.parentNode) return; const local: any = readCurrentLocalUser() || {}; const handle = String(local.handle || local.username || '').replace(/^@/, '') || 'eliaspereira77'; const btn = doc.createElement('button'); btn.id = 'btnShareMyProfileHost'; btn.type = 'button'; btn.textContent = '🔗 Compartilhar meu perfil'; btn.style.cssText = 'margin-top:10px;background:#0b3fa8;color:#fff;border:0;border-radius:999px;padding:10px 22px;font-weight:800;cursor:pointer'; btn.onclick = async () => { const url = window.location.origin + window.location.pathname + '?u=' + encodeURIComponent(handle); try { if (navigator.share) await navigator.share({ title: 'Meu perfil na SOUSA Sphere', text: 'Siga-me na SOUSA Sphere: ' + url, url }); else { await navigator.clipboard.writeText(url); showToast('Link do seu perfil copiado: ' + url); } } catch {} }; edit.parentNode.insertBefore(btn, edit.nextSibling); } catch {} }, 1000); return () => { window.removeEventListener('message', onMessage); window.clearInterval(shareTimer); };   }, []); useEffect(() => { (window as any).SOUSA_USER = isAuthenticated ? { displayName: authUser?.displayName || localSessionUser?.fullName || '' } : null; window.dispatchEvent(new CustomEvent('sousa-auth-changed')); }, [isAuthenticated, authUser, localSessionUser]);

  if (!showAuditorShell && activeView === 'preview' && !isAuthenticated) {
    return (
      <div className="flex min-h-screen w-screen flex-col overflow-x-hidden bg-[#F2F5FA]">
        {gmpQuotaBanner}
        <SousaWelcomeScreen
          onLoginSuccess={handleAuthModalComplete}
          onOpenSignup={() => {
            setAuthModalInitialTab('signup');
            setAuthModalOpen(true);
          }}
        />
        {sharedModals}
      </div>
    );
  }

  if (!showAuditorShell && activeView === 'preview' && activeHtmlFile) {
    return (
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-white">
        {gmpQuotaBanner}
        {isFounderHost && (
          <header className="z-30 flex h-13 shrink-0 items-center justify-between gap-4 border-b-2 border-[#FFD700] bg-gradient-to-r from-[#09226B] via-[#143FA8] to-[#1D58DB] pl-2 pr-4 shadow-md">
            <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
              <SousaEmblem size={36} className="shrink-0 drop-shadow-[0_0_10px_rgba(255,224,56,0.58)]" />
              <span className="font-display bg-gradient-to-b from-[#FFFFFF] via-[#FFE845] to-[#E58E00] bg-clip-text text-[19px] leading-none font-black tracking-[0.07em] uppercase text-transparent [filter:drop-shadow(0_1px_0_#9E5E00)_drop-shadow(0_2px_0_#6B3C00)_drop-shadow(0_3px_0_#071952)_drop-shadow(0_4px_5px_rgba(3,10,36,0.85))]">
                SOUSA SPHERE
              </span>
            </div>

            <div className="flex min-w-0 flex-1 justify-center">
              <GlobalFileSearchBar
                files={files}
                query={globalSearchQuery}
                onQueryChange={setGlobalSearchQuery}
                onSelectMatch={handleJumpToSearchMatch}
                compact
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAuditorShell(true);
                setActiveView('overview');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFD700] bg-gradient-to-r from-[#FFE438] to-[#FFB703] px-3 py-1.5 text-xs font-extrabold text-[#061852] transition-all duration-150 hover:brightness-105 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              Auditor Técnico
            </button>
          </header>
        )}
        <LivePreviewFrame
          activeHtmlFile={activeHtmlFile}
          allFiles={files}
          findingsCount={report?.counts.total ?? 0}
          immersiveMode
          hideDiagnostics={!isFounderHost}
          outboundMessage={outboundMessage}
          onDownloadHtml={handleDownloadRefinedHtml}
          onRequestInstall={handleRequestInstall}
          onOpenMaps={() => setMapsModalOpen(true)}
          onOpenSousaIA={() => setIaModalOpen(true)}
          onOpenAuth={(tab) => {
            setAuthModalInitialTab(tab === 'login' ? 'login' : 'signup');
            setAuthModalOpen(true);
          }}
          onSaveProfileFirestore={(payload) => {
            void handleSaveProfileFirestore(payload);
          }}
          onRequestProfileHydration={handleRequestProfileHydration}
          onCloseUserAccount={() => {
            void handleCloseUserAccount();
          }}
          onSignOutSession={() => {
            void handleSignOutSession();
          }}
          onUserPhotoUpdated={handleIframePhotoUpdated}
          onSessionRoleChange={setIframeIsFounder}
          onSyncAdsBoostFirestore={handleSyncAdsBoostFirestore}
          onSyncSocialConnection={handleSyncSocialConnection}
          onOpenAudit={() => {
            if (!isFounderHost) return;
            setShowAuditorShell(true);
            setActiveView('overview');
          }}
        />
        {sharedModals}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#E8F0FE] text-[#061442]">
      {gmpQuotaBanner}
      <div className="flex min-h-screen flex-1">
      <input
        ref={hiddenFileInputRef}
        type="file"
        multiple
        accept=".html,.htm,.css,.js,.mjs,.ts,.json,.sql,.txt"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFilesSelected(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <Suspense fallback={null}>
        <Sidebar
          activeView={activeView}
          onSelectView={setActiveView}
          files={files}
          selectedFileId={selectedFileId}
          onSelectFile={setSelectedFileId}
          onRemoveFile={handleRemoveFile}
          onClearAll={handleClearAll}
          onTriggerUpload={() => hiddenFileInputRef.current?.click()}
          report={report}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-3.5 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
              aria-label="Abrir navegação"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 truncate text-sm text-slate-500 xl:flex">
              <span className="font-medium text-[#0A1642] whitespace-nowrap">
                Auditor Técnico
              </span>
              <span aria-hidden="true">/</span>
              <span className="truncate text-slate-700">{VIEW_LABELS[activeView]}</span>
            </div>
            <div className="min-w-0 flex-1">
              <GlobalFileSearchBar
                files={files}
                query={globalSearchQuery}
                onQueryChange={setGlobalSearchQuery}
                onSelectMatch={handleJumpToSearchMatch}
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!pwa.isInstalled && (
              <button
                type="button"
                onClick={handleRequestInstall}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0A1642] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Smartphone className="h-3.5 w-3.5 text-[#0A1642]" />
                Instalar App
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveView('preview');
                setShowAuditorShell(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#C98200] bg-gradient-to-r from-[#FFE438] to-[#FFB703] px-3 py-2 text-xs font-extrabold text-[#061852] shadow-xs transition-all hover:brightness-105 whitespace-nowrap shrink-0"
            >
              Abrir SOUSA Sphere
            </button>

            <button
              type="button"
              onClick={() => hiddenFileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-md bg-gradient-to-r from-[#0E3399] to-[#1D58DB] px-3.5 py-2 text-xs font-semibold text-white transition-all hover:brightness-110 whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5 text-[#FFE438]" />
              Carregar arquivos
            </button>

            {authUser ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair
                </button>
                <div
                  className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#FFD700] bg-[#0A1642] text-xs font-bold text-[#FFD700]"
                  title={authUser.displayName || authUser.email || 'Perfil ativo'}
                >
                  {authUser.photoURL ? (
                    <img
                      src={authUser.photoURL}
                      alt={authUser.displayName || 'Foto do perfil'}
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span>
                      {(authUser.displayName || authUser.email || 'ES').slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      setCloudNotice(null);
                      await signInWithGoogle();
                    } catch (err) {
                      console.error('[Auditor Técnico · Auth]', err);
                      setCloudNotice('Falha ao autenticar com Google. Tente novamente.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0A1642] transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Entrar com Google
                </button>
                <div
                  className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#FFD700] bg-[#0A1642] text-xs font-bold text-[#FFD700]"
                  title="Elias Pereira de Sousa · Fundador #001"
                >
                  <img
                    src={localUserPhoto || OFFICIAL_PROFILE_AVATAR}
                    alt="Elias Pereira de Sousa"
                    className="h-full w-full object-cover object-top"
                  />
                  <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                </div>
              </div>
            )}
          </div>
        </header>

        <main
          className={
            activeView === 'preview'
              ? 'flex-1 px-3 py-3 lg:px-4 lg:py-3'
              : 'flex-1 px-5 py-6 lg:px-8 lg:py-8'
          }
        >
          <Suspense
            fallback={
              <div className="mx-auto max-w-6xl py-10 text-center text-xs text-slate-500">
                Carregando módulo...
              </div>
            }
          >
          {files.length === 0 || !report ? (
            <UploadWorkspace
              onFilesSelected={handleFilesSelected}
              onPasteCode={handlePasteCode}
              hasExistingFiles={false}
            />
          ) : activeView === 'preview' ? (
            <LivePreviewFrame
              activeHtmlFile={activeHtmlFile}
              allFiles={files}
              findingsCount={report.counts.total}
              outboundMessage={outboundMessage}
              onDownloadHtml={handleDownloadRefinedHtml}
              onRequestInstall={handleRequestInstall}
              onOpenMaps={() => setMapsModalOpen(true)}
              onOpenSousaIA={() => setIaModalOpen(true)}
              onOpenAuth={(tab) => {
                setAuthModalInitialTab(tab === 'login' ? 'login' : 'signup');
                setAuthModalOpen(true);
              }}
              onSaveProfileFirestore={(payload) => {
                void handleSaveProfileFirestore(payload);
              }}
              onRequestProfileHydration={handleRequestProfileHydration}
              onCloseUserAccount={() => {
                void handleCloseUserAccount();
              }}
              onSignOutSession={() => {
                void handleSignOutSession();
              }}
              onUserPhotoUpdated={handleIframePhotoUpdated}
              onSyncAdsBoostFirestore={handleSyncAdsBoostFirestore}
              onSyncSocialConnection={handleSyncSocialConnection}
              onOpenAudit={() => setActiveView('overview')}
            />
          ) : (
            <div className="mx-auto max-w-6xl space-y-6">
              {activeView === 'overview' && (
                <>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h1 className="text-2xl font-bold tracking-tight text-[#0D2F8E]">
                        Resumo da auditoria
                      </h1>
                      <p className="mt-1 text-sm text-[#243F85]">
                        Análise estática executada em {report.generatedAt} sobre{' '}
                        {report.files.length} arquivo(s) do projeto SOUSA Sphere.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleRunWolverineAutoFix}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#FFD700] bg-gradient-to-r from-[#0E3399] to-[#1D58DB] px-3 py-1.5 text-xs font-semibold text-[#FFE438] transition-all hover:brightness-110 whitespace-nowrap"
                      >
                        Autocorreção Wolverine
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadRefinedHtml}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0A1642] transition-colors hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Baixar HTML corrigido
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView('precommit')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1642] hover:underline whitespace-nowrap"
                      >
                        Checklist pré-commit (.md)
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {wolverineNotice && (
                    <div className="rounded-lg border border-[#D4A900] bg-[#FFFDF0] px-4 py-2.5 text-xs font-medium text-[#0A1642]">
                      {wolverineNotice}
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => setActiveView('precommit')}
                      className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300"
                    >
                      <div className="text-xs text-slate-500">Críticos (pré-commit)</div>
                      <div
                        className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
                          report.counts.critical > 0 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {report.counts.critical}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        {report.counts.critical > 0
                          ? 'Corrigir antes de commit/push'
                          : 'Sem bloqueadores detectados'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveView('dna_shield')}
                      className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300"
                    >
                      <div className="text-xs text-slate-500">DNA e Blindagem (Sousa 2.0)</div>
                      <div className="mt-1.5 font-mono text-2xl font-semibold text-[#0A1642] tabular-nums">
                        {report.counts.byCategory.dna_shield}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        N+1, paginação, WebP, Rate Limit, RLS e SSOT
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveView('duplications')}
                      className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300"
                    >
                      <div className="text-xs text-slate-500">Duplicações</div>
                      <div className="mt-1.5 font-mono text-2xl font-semibold text-[#0A1642] tabular-nums">
                        {report.counts.byCategory.duplications}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        IDs, funções JS, seletores CSS e listeners
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveView('security')}
                      className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300"
                    >
                      <div className="text-xs text-slate-500">LGPD e segurança</div>
                      <div className="mt-1.5 font-mono text-2xl font-semibold text-[#0A1642] tabular-nums">
                        {report.counts.byCategory.security}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        Chaves, PII, URLs sensíveis e XSS
                      </div>
                    </button>
                  </div>

                  <section className="rounded-lg border border-slate-200 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold text-[#0A1642]">
                          Validação de Compressão Automática de Imagens (WebP &lt;= 150 KB)
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {report.imageCompression.generalRecommendation}
                        </p>
                      </div>
                      <span
                        className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold ${
                          report.imageCompression.nonCompliantFiles === 0
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-amber-50 text-amber-900'
                        }`}
                      >
                        {report.imageCompression.compliantFiles}/{report.imageCompression.totalFilesAudited}{' '}
                        conforme(s) · {report.imageCompression.targetFormat} &lt;={report.imageCompression.maxSizeKb} KB
                      </span>
                    </div>
                  </section>

                  <section className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <div className="border-b border-slate-200 px-5 py-3.5">
                      <h2 className="text-sm font-semibold text-slate-900">
                        Arquivos analisados
                      </h2>
                    </div>
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="px-4 py-2.5 font-semibold">Arquivo</th>
                          <th className="px-4 py-2.5 text-right font-semibold">Linhas</th>
                          <th className="px-4 py-2.5 font-semibold">Charset UTF-8</th>
                          <th className="px-4 py-2.5 font-semibold">Paleta SOUSA Sphere</th>
                          <th className="px-4 py-2.5 text-right font-semibold">Críticos</th>
                          <th className="px-4 py-2.5 text-right font-semibold">Atenção</th>
                          <th className="px-4 py-2.5 text-right font-semibold">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {report.files.map((fs) => (
                          <tr key={fs.fileId} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono font-medium text-slate-900">
                              <span className="inline-flex items-center gap-2">
                                <FileCode2 className="h-3.5 w-3.5 text-[#0A1642]" />
                                {fs.fileName}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                              {fs.totalLines}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {fs.hasCharsetMeta === null
                                ? 'N/A'
                                : fs.hasCharsetMeta
                                  ? 'Declarado'
                                  : 'Ausente (crítico)'}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {[
                                fs.detectedColors.navy ? '#0A1642' : null,
                                fs.detectedColors.gold ? '#FFD700' : null,
                                fs.detectedColors.white ? 'Branco' : null,
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'Não detectada neste arquivo'}
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-mono tabular-nums ${
                                fs.criticalCount > 0
                                  ? 'font-semibold text-red-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {fs.criticalCount}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                              {fs.warningCount}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedFileId(fs.fileId);
                                  setHighlightedLine(null);
                                  setActiveView('source');
                                }}
                                className="font-medium text-[#0A1642] hover:underline"
                              >
                                Inspecionar
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>

                  <section className="rounded-lg border border-slate-200 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-semibold text-[#0A1642]">
                          Histórico de auditorias na nuvem
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Salve snapshots da auditoria com o relatório de 4 pontos vinculado à sua conta.
                        </p>
                      </div>

                      {authUser ? (
                        <button
                          type="button"
                          disabled={savingSnapshot || !true}
                          title={
                            true
                              ? 'Salvar snapshot da auditoria no Firestore'
                              : 'Verifique seu e-mail para liberar a gravação na nuvem'
                          }
                          onClick={async () => {
                            if (!report || !authUser) return;
                            if (!true) {
                              setCloudNotice('Verifique seu e-mail antes de salvar snapshots na nuvem.');
                              return;
                            }
                            setSavingSnapshot(true);
                            setCloudNotice(null);
                            try {
                              await saveAuditSnapshot(
                                authUser,
                                report,
                                `Auditoria ${activeHtmlFile?.name ?? 'SOUSA Sphere'}`,
                                snapshotNotes
                              );
                              setSnapshotNotes('');
                              setCloudNotice('Snapshot salvo com sucesso.');
                            } catch (err) {
                              console.error('[Auditor Técnico · SaveSnapshot]', err);
                              const msg = err instanceof Error ? err.message : '';
                              setCloudNotice(
                                msg.includes('Quota exceeded')
                                  ? 'Cota diária gratuita atingida; ela será renovada amanhã.'
                                  : msg || 'Erro ao salvar snapshot. Verifique sua autenticação.'
                              );
                            } finally {
                              setSavingSnapshot(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#0A1642] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#122463] disabled:opacity-60 whitespace-nowrap"
                        >
                          <CloudUpload className="h-3.5 w-3.5 text-[#FFD700]" />
                          {savingSnapshot
                            ? 'Salvando...'
                            : true
                              ? 'Salvar auditoria atual'
                              : 'Verifique o e-mail para salvar'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void signInWithGoogle()}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0A1642] hover:bg-slate-50 whitespace-nowrap"
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          Entrar com Google para salvar
                        </button>
                      )}
                    </div>

                    {authUser && (
                      <div className="mt-3">
                        <input
                          type="text"
                          value={snapshotNotes}
                          onChange={(e) => setSnapshotNotes(e.target.value)}
                          maxLength={2000}
                          placeholder="Observação técnica opcional para este snapshot..."
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0A1642] focus:outline-none"
                        />
                      </div>
                    )}

                    {cloudNotice && (
                      <p className="mt-2 text-xs font-medium text-[#0A1642]">{cloudNotice}</p>
                    )}

                    {authUser && savedRuns.length > 0 && (
                      <ul className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
                        {savedRuns.map((run) => (
                          <li
                            key={run.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900">
                                {run.title}{' '}
                                <span
                                  className={`ml-1.5 font-mono text-[11px] ${
                                    run.status === 'resolved'
                                      ? 'text-emerald-700'
                                      : 'text-amber-700'
                                  }`}
                                >
                                  [{run.status === 'resolved' ? 'Resolvida' : 'Aberta'}]
                                </span>
                              </div>
                              <div className="mt-0.5 text-slate-600 tabular-nums">
                                {run.fileCount} arquivo(s) · Críticos: {run.criticalCount} · Atenção:{' '}
                                {run.warningCount} ·{' '}
                                {new Date(run.createdAtMs).toLocaleString('pt-BR')}
                              </div>
                              {run.notes && (
                                <div className="mt-1 text-slate-500">{run.notes}</div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {run.status === 'open' && (
                                <button
                                  type="button"
                                  onClick={() => void resolveAuditSnapshot(run.id, run.notes)}
                                  className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Marcar resolvida
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void deleteAuditSnapshot(run.id)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:border-red-300 hover:text-red-700"
                                aria-label={`Excluir ${run.title}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <FindingsList
                    title="Todos os achados prioritários"
                    subtitle="Ordenados por criticidade (bloqueadores primeiro) com referências exatas de arquivo, linha e correção enxuta."
                    findings={report.findings}
                    onJumpToLine={handleJumpToLine}
                  />
                </>
              )}

              {activeView === 'dna_shield' && (
                <FindingsList
                  title="DNA, Bastidores e Blindagem no Servidor (Sousa 2.0)"
                  subtitle="Auditoria de consultas N+1, paginação, WebP <= 150 KB, cache, Rate Limit/anti-bot, trava < 13 anos, etiqueta IA server-side/RLS e Lei SSOT."
                  findings={report.findings}
                  fixedCategory="dna_shield"
                  onJumpToLine={handleJumpToLine}
                />
              )}

              {activeView === 'duplications' && (
                <FindingsList
                  title="Duplicações e redundâncias"
                  subtitle="IDs HTML repetidos, funções JavaScript redeclaradas, manipuladores de eventos duplicados e seletores/propriedades CSS redundantes."
                  findings={report.findings}
                  fixedCategory="duplications"
                  onJumpToLine={handleJumpToLine}
                />
              )}

              {activeView === 'security' && (
                <FindingsList
                  title="Segurança e privacidade (LGPD / PII)"
                  subtitle="Chaves de API, tokens, credenciais hardcoded, possíveis dados pessoais reais (CPF, telefone, e-mail), URLs sensíveis e riscos de XSS."
                  findings={report.findings}
                  fixedCategory="security"
                  onJumpToLine={handleJumpToLine}
                />
              )}

              {activeView === 'encoding' && (
                <FindingsList
                  title="Codificação e integridade de texto (UTF-8 / Mojibake)"
                  subtitle="Verificação de <meta charset='UTF-8'>, posição nos primeiros 1024 bytes, atributo lang, BOM e caracteres acentuados corrompidos."
                  findings={report.findings}
                  fixedCategory="encoding"
                  onJumpToLine={handleJumpToLine}
                />
              )}

              {activeView === 'local_vs_backend' && (
                <LocalBackendMatrix
                  items={report.localBackendItems}
                  onJumpToLine={handleJumpToLine}
                />
              )}

              {activeView === 'precommit' && (
                <PreCommitChecklist
                  report={report}
                  onJumpToLine={handleJumpToLine}
                />
              )}

              {activeView === 'source' && (
                <SourceInspector
                  files={files}
                  selectedFileId={selectedFileId}
                  highlightedLine={highlightedLine}
                  searchHighlightTerm={sourceSearchTerm}
                  findings={report.findings}
                  onSelectFile={setSelectedFileId}
                  onSelectLine={setHighlightedLine}
                  onClearSearchHighlight={() => setSourceSearchTerm('')}
                />
              )}
            </div>
          )}
          </Suspense>
        </main>
      </div>
      </div>
      {sharedModals}
    </div>
  );
}

export default function App() {
  return (
    <>
      <AuditorApp />
    </>
  );
}
