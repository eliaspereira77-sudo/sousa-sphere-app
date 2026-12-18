import React, { useCallback, useEffect, useRef, useState } from 'react';
import { wolverineFetch } from '../lib/wolverineClient';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { LocateFixed, MapPin, Navigation, Search, Send, X } from 'lucide-react';

export interface SelectedMapLocation {
  id: string;
  name: string;
  address: string;
  position: { lat: number; lng: number };
}

interface SousaMapsModalProps {
  open: boolean;
  onClose: () => void;
  onShareLocation?: (loc: SelectedMapLocation) => void;
}

const BRAZIL_DEFAULT_CENTER = { lat: -14.235, lng: -51.9253 };

const QUICK_SEARCH_QUERIES = [
  { label: 'Itinga do Pará - PA', query: 'Itinga do Pará, PA, Brasil' },
  { label: 'Dom Eliseu - PA', query: 'Dom Eliseu, PA, Brasil' },
  { label: 'Praças · Itinga do Pará', query: 'Praça em Itinga do Pará, PA' },
  { label: 'Serviços · Dom Eliseu', query: 'Prefeitura Dom Eliseu, PA' },
];

function isQuotaError(err: unknown): boolean {
  const txt = err instanceof Error ? err.message : String(err ?? '');
  return /OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|OverQuotaMapError|QuotaExceededError|429/i.test(txt);
}

interface MapsWorkspaceProps {
  onShareLocation?: (loc: SelectedMapLocation) => void;
  onClose: () => void;
}

const MapsWorkspace: React.FC<MapsWorkspaceProps> = ({ onShareLocation, onClose }) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const apiStatus = useApiLoadingStatus();
  const [markerRef, marker] = useAdvancedMarkerRef();

  const [queryText, setQueryText] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [places, setPlaces] = useState<SelectedMapLocation[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<SelectedMapLocation | null>(null);
  const [userGps, setUserGps] = useState<{ lat: number; lng: number } | null>(null);
  const [searching, setSearching] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const bootstrappedRef = useRef(false);

  const focusLocation = useCallback(
    (loc: SelectedMapLocation, zoomLevel = 13) => {
      setSelectedPlace(loc);
      setInfoOpen(true);
      if (map) {
        map.panTo(loc.position);
        map.setZoom(zoomLevel);
      }
    },
    [map]
  );

  const runTextSearch = useCallback(
    async (textQuery: string) => {
      if (!placesLib || !textQuery.trim()) return;
      setSearching(true);
      setStatusMessage(null);
      try {
        const { Place } = placesLib;
        const response = await Place.searchByText({
          textQuery: textQuery.trim(),
          fields: ['id', 'displayName', 'formattedAddress', 'location'],
          language: 'pt-BR',
          region: 'BR',
          maxResultCount: 6,
        });

        const found: SelectedMapLocation[] = (response.places ?? [])
          .filter((p) => Boolean(p.location))
          .map((p, idx) => ({
            id: p.id || `place-${idx}-${Date.now()}`,
            name: p.displayName || textQuery,
            address: p.formattedAddress || 'Endereço via Google Maps Platform',
            position: {
              lat: p.location!.lat(),
              lng: p.location!.lng(),
            },
          }));

        setPlaces(found);
        if (found.length > 0) {
          focusLocation(found[0], 13);
        } else {
          setStatusMessage('Nenhum local encontrado para esta busca.');
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setStatusMessage(
          'Não foi possível consultar locais no Google Maps agora. Verifique a conexão ou tente novamente.'
        );
      } finally {
        setSearching(false);
      }
    },
    [placesLib, focusLocation]
  );

  // Carrega automaticamente Itinga do Pará - PA e Dom Eliseu - PA direto da Places API (New)
  useEffect(() => {
    if (!placesLib || !map || bootstrappedRef.current) return;
    bootstrappedRef.current = true;

    const bootstrapRegion = async () => {
      setSearching(true);
      try {
        const { Place } = placesLib;
        const [itingaRes, domEliseuRes] = await Promise.all([
          Place.searchByText({
            textQuery: 'Itinga do Pará, PA, Brasil',
            fields: ['id', 'displayName', 'formattedAddress', 'location'],
            language: 'pt-BR',
            region: 'BR',
            maxResultCount: 1,
          }),
          Place.searchByText({
            textQuery: 'Dom Eliseu, PA, Brasil',
            fields: ['id', 'displayName', 'formattedAddress', 'location'],
            language: 'pt-BR',
            region: 'BR',
            maxResultCount: 1,
          }),
        ]);

        const combined: SelectedMapLocation[] = [];
        const firstItinga = itingaRes.places?.[0];
        if (firstItinga?.location) {
          combined.push({
            id: firstItinga.id || 'itinga-pa',
            name: firstItinga.displayName || 'Itinga do Pará - PA',
            address: firstItinga.formattedAddress || 'Itinga do Pará - PA',
            position: { lat: firstItinga.location.lat(), lng: firstItinga.location.lng() },
          });
        }
        const firstDom = domEliseuRes.places?.[0];
        if (firstDom?.location) {
          combined.push({
            id: firstDom.id || 'dom-eliseu-pa',
            name: firstDom.displayName || 'Dom Eliseu - PA',
            address: firstDom.formattedAddress || 'Dom Eliseu - PA',
            position: { lat: firstDom.location.lat(), lng: firstDom.location.lng() },
          });
        }

        if (combined.length > 0) {
          setPlaces(combined);
          focusLocation(combined[0], 10);
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setStatusMessage('Sincronização inicial aguardando consulta. Use a busca acima para localizar endereços.');
      } finally {
        setSearching(false);
      }
    };

    void bootstrapRegion();
  }, [placesLib, map, focusLocation]);

  // Autocomplete moderno (Places API New) com AutocompleteSessionToken
  useEffect(() => {
    if (!placesLib) return;
    const trimmed = queryText.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      return;
    }

    const timer = window.setTimeout(() => {
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        includedRegionCodes: ['br'],
        language: 'pt-BR',
      })
        .then((res) => {
          setSuggestions(res.suggestions ?? []);
        })
        .catch((err) => {
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setSuggestions([]);
        });
    }, 260);

    return () => window.clearTimeout(timer);
  }, [placesLib, queryText]);

  const handleSelectSuggestion = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setSearching(true);
    setStatusMessage(null);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['id', 'displayName', 'formattedAddress', 'location'],
      });
      // Reinicia o sessionToken após fetchFields (melhor prática Places API New)
      sessionTokenRef.current = null;
      setSuggestions([]);
      setQueryText('');

      if (place.location) {
        const loc: SelectedMapLocation = {
          id: place.id || `sel-${Date.now()}`,
          name: place.displayName || 'Local selecionado',
          address: place.formattedAddress || 'Endereço Google Maps',
          position: { lat: place.location.lat(), lng: place.location.lng() },
        };
        setPlaces((prev) => [loc, ...prev.filter((item) => item.id !== loc.id)].slice(0, 6));
        focusLocation(loc, 14);
      }
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setStatusMessage('Não foi possível obter os detalhes deste endereço.');
    } finally {
      setSearching(false);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setStatusMessage('Geolocalização não disponível neste navegador.');
      return;
    }
    setStatusMessage('Obtendo sua localização atual com seu consentimento...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserGps(coords);
        setStatusMessage('Localização atual sincronizada no mapa.');
        if (map) {
          map.panTo(coords);
          map.setZoom(14);
        }
      },
      () => {
        setStatusMessage('Permissão de localização recusada ou indisponível.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Barra de busca + atalhos regionais */}
      <div className="flex flex-col gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSuggestions([]);
            void runTextSearch(queryText);
          }}
          className="relative flex flex-wrap gap-2"
        >
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Buscar rua, praça ou ponto em Itinga do Pará / Dom Eliseu - PA..."
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-[#0A1642] placeholder:text-slate-400 focus:border-[#0A1642] focus:outline-none"
            />
            {suggestions.length > 0 && (
              <ul className="absolute right-0 left-0 z-30 mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                {suggestions.map((s, idx) => (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(s)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-800 hover:bg-[#EBF2FF]"
                    >
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0A1642]" />
                      <span className="truncate">{s.placePrediction?.text.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0A1642] px-4 text-xs font-bold text-white hover:bg-[#16307D] disabled:opacity-60 whitespace-nowrap"
          >
            <Search className="h-3.5 w-3.5 text-[#FFD700]" />
            {searching ? 'Buscando...' : 'Buscar'}
          </button>
          <button
            type="button"
            onClick={handleLocateMe}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A1642] hover:bg-slate-50 whitespace-nowrap"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            Minha posição
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_SEARCH_QUERIES.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => void runTextSearch(q.query)}
              className="rounded-md border border-slate-200 bg-[#F4F6FA] px-2.5 py-1 text-xs font-semibold text-[#0A1642] hover:border-[#0A1642] hover:bg-[#EBF2FF]"
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {statusMessage}
        </div>
      )}

      {apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800">
          Não foi possível inicializar o Google Maps JavaScript API neste momento.
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="h-[420px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
            <GoogleMap
              defaultCenter={BRAZIL_DEFAULT_CENTER}
              defaultZoom={4}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              {places.map((loc) => {
                const isSelected = selectedPlace?.id === loc.id;
                return (
                  <AdvancedMarker
                    key={loc.id}
                    ref={isSelected ? markerRef : undefined}
                    position={loc.position}
                    title={loc.name}
                    onClick={() => focusLocation(loc, 13)}
                  >
                    <Pin
                      background={isSelected ? '#0A1642' : '#1D4ED8'}
                      borderColor="#FFD700"
                      glyphColor="#FFD700"
                    />
                  </AdvancedMarker>
                );
              })}

              {userGps && (
                <AdvancedMarker position={userGps} title="Sua localização atual">
                  <Pin background="#16A34A" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
                </AdvancedMarker>
              )}

              {selectedPlace && infoOpen && marker && (
                <InfoWindow anchor={marker} onClose={() => setInfoOpen(false)}>
                  <div className="max-w-[220px] p-1 text-xs text-[#0A1642]">
                    <div className="font-bold">{selectedPlace.name}</div>
                    <div className="mt-0.5 text-slate-600">{selectedPlace.address}</div>
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
            <div className="space-y-2 overflow-y-auto">
              <div className="text-xs font-bold text-[#0A1642]">
                Locais sincronizados ({places.length})
              </div>
              {places.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Use a busca ou os atalhos regionais para carregar pontos reais via Google Maps Platform.
                </p>
              ) : (
                places.map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => focusLocation(loc, 13)}
                    className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors ${
                      selectedPlace?.id === loc.id
                        ? 'border-[#0A1642] bg-[#EBF2FF]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-[#0A1642]">{loc.name}</div>
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                      {loc.address}
                    </div>
                  </button>
                ))
              )}
            </div>

            {selectedPlace && onShareLocation && (
              <button
                type="button"
                onClick={() => {
                  onShareLocation(selectedPlace);
                  onClose();
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0A1642] px-3 py-2 text-xs font-bold text-white hover:bg-[#16307D]"
              >
                <Send className="h-3.5 w-3.5 text-[#FFD700]" />
                Compartilhar local no Feed
              </button>
            )}
          </div>
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        Sincronizado com Google Maps Platform (Maps JavaScript API e Places API New). Uso sujeito aos{' '}
        <a
          href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#0A1642] underline"
        >
          Termos do Google Maps
        </a>
        .
      </p>
    </div>
  );
};

export const SousaMapsModal: React.FC<SousaMapsModalProps> = ({
  open,
  onClose,
  onShareLocation,
}) => {
  const [apiKey, setApiKey] = useState<string>(
    () => import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || ''
  );
  const [loadingKey, setLoadingKey] = useState(false);

  useEffect(() => {
    if (!open || apiKey) return;
    setLoadingKey(true);
    wolverineFetch('/api/maps-config', { timeoutMs: 8000, retries: 2 })
      .then((res) => (res.ok ? res.json() : { apiKey: '' }))
      .then((data: { apiKey?: string }) => {
        if (data.apiKey) setApiKey(data.apiKey);
      })
      .catch(() => {
        // noop
      })
      .finally(() => setLoadingKey(false));
  }, [open, apiKey]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060E2B]/60 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sousa-maps-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[#FFD700] bg-[#0A1642] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Navigation className="h-5 w-5 text-[#FFD700]" />
            <div>
              <h2 id="sousa-maps-title" className="text-sm font-extrabold tracking-tight">
                SOUSA Sphere · Google Maps (Itinga do Pará / Dom Eliseu - PA)
              </h2>
              <p className="text-[11px] text-slate-300">
                Mapa interativo em tempo real com busca de endereços e marcação na praça digital
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/10 p-1.5 text-white hover:bg-white/20"
            aria-label="Fechar mapa"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5">
          {loadingKey ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-600">
              Conectando ao Google Maps Platform...
            </div>
          ) : !apiKey ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
              <p className="font-bold">Chave do Google Maps aguardando carregamento no ambiente.</p>
              <p className="mt-1 text-xs">
                Reinicie ou recarregue a visualização após o provisionamento do Google Maps Platform
                para ativar o mapa interativo.
              </p>
            </div>
          ) : (
            <APIProvider apiKey={apiKey} language="pt-BR" region="BR">
              <MapsWorkspace onShareLocation={onShareLocation} onClose={onClose} />
            </APIProvider>
          )}
        </div>
      </div>
    </div>
  );
};
