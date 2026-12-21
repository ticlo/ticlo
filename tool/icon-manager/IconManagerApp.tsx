import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Alert,
  Button,
  Checkbox,
  ConfigProvider,
  Input,
  InputNumber,
  Modal,
  Segmented,
  Select,
  Slider,
  Space,
  Switch,
  Tag,
  message,
} from 'antd';
import {parseIcon, svgBackground, type IconBackground, type IconText} from '@ticlo/editor/icon/IconDefinition.ts';
import {TIcon} from '@ticlo/editor/icon/Icon.tsx';
import {darkTheme, theme} from '@ticlo/editor/style/theme.ts';
import {formatIcon, validateIconString} from './icon-format.ts';
import {detectSvgSource, normalizeUploadedSvg, validateSvgName} from './svg-normalize.ts';
import {
  type IconAssets,
  type IconCatalogResponse,
  type IconEntry,
  type SaveIconsResponse,
  type SvgIconSource,
  type UploadSvgResponse,
} from './types.ts';

type FilterMode = 'all' | 'functions' | 'categories' | 'issues' | 'modified';
type GroupMode = 'category' | 'package' | 'flat';
type BgType = 'none' | 'svg' | 'antd' | 'path';

const POSITIONS: Array<{value: string; label: string}> = [
  {value: 'tl', label: 'TL'},
  {value: 't', label: 'T'},
  {value: 'tr', label: 'TR'},
  {value: 'l', label: 'L'},
  {value: '', label: '•'},
  {value: 'r', label: 'R'},
  {value: 'bl', label: 'BL'},
  {value: 'b', label: 'B'},
  {value: 'br', label: 'BR'},
];

const QUICK_SYMBOLS = ['🞥', '×', '−', '÷', '⩾', '⩽', '∪', '⋈', 'Σ', '→', '↓', '⚛', '⬠', '◇', '▭', '◯', '△', '⌁'];

function FolderGlyph({color}: {color: string}) {
  return (
    <svg viewBox="0 0 24 24" fill={`#${color}`} aria-hidden="true">
      <path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z" />
    </svg>
  );
}

function reloadIconsStylesheet(stamp = Date.now()): Promise<void> {
  const link =
    (document.getElementById('im-icons-css') as HTMLLinkElement | null) ??
    Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).find((el) =>
      el.href.includes('icons.css')
    ) ??
    null;
  if (!link) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      link.removeEventListener('load', finish);
      link.removeEventListener('error', finish);
      resolve();
    };
    link.addEventListener('load', finish);
    link.addEventListener('error', finish);
    const url = new URL(link.href);
    url.searchParams.set('t', String(stamp));
    link.href = url.toString();
  });
}

function getMissingSvgName(icon: string, svgIcons: string[]): string {
  if (!icon) return '';
  const parsed = parseIcon(icon);
  if (parsed.background?.type === 'svg' && !svgIcons.includes(parsed.background.value)) {
    return parsed.background.value;
  }
  return '';
}

export function IconManagerApp() {
  const [messageApi, contextHolder] = message.useMessage();
  const [darkMode, setDarkMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [entries, setEntries] = useState<IconEntry[]>([]);
  const [assets, setAssets] = useState<IconAssets>({svgIcons: [], antdIcons: []});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [groupBy, setGroupBy] = useState<GroupMode>('category');
  const [showHidden, setShowHidden] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [assetSearch, setAssetSearch] = useState('');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadName, setUploadName] = useState('');
  const [uploadSource, setUploadSource] = useState<SvgIconSource | undefined>(undefined);
  const [uploadSourceDetected, setUploadSourceDetected] = useState(false);
  const [uploadSvg, setUploadSvg] = useState('');
  const [uploadOverwrite, setUploadOverwrite] = useState(false);
  const [uploadAuto, setUploadAuto] = useState(true);
  const [uploadApplySelected, setUploadApplySelected] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    document.body.style.colorScheme = darkMode ? 'dark' : 'light';
  }, [darkMode]);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/__icon-manager/api/catalog', {cache: 'no-store'});
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as IconCatalogResponse;
      setEntries(data.entries);
      setAssets(data.assets);
      setSelectedId((prev) => {
        if (prev && data.entries.some((e) => e.entryId === prev)) return prev;
        return data.entries[0]?.entryId ?? null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  const entryMap = useMemo(() => new Map(entries.map((e) => [e.entryId, e])), [entries]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, IconEntry>();
    for (const e of entries) {
      if (e.kind === 'category') {
        map.set(e.id.replace(/:$/, ''), e);
      }
    }
    return map;
  }, [entries]);

  const getOwnIcon = useCallback(
    (entry: IconEntry): string => {
      if (Object.prototype.hasOwnProperty.call(drafts, entry.entryId)) {
        return drafts[entry.entryId];
      }
      return entry.icon ?? '';
    },
    [drafts]
  );

  const isDirty = useCallback(
    (entry: IconEntry): boolean => {
      if (!Object.prototype.hasOwnProperty.call(drafts, entry.entryId)) return false;
      return drafts[entry.entryId] !== (entry.icon ?? '');
    },
    [drafts]
  );

  const getPreviewIcon = useCallback(
    (entry: IconEntry): string => {
      const own = getOwnIcon(entry);
      if (own) return own;
      if (entry.kind === 'category') return '';
      const cat =
        (entry.category ? categoryMap.get(entry.category) : undefined) ||
        (entry.libraryId != null ? categoryMap.get(entry.libraryId) : categoryMap.get('other'));
      if (!cat) return '';
      return getOwnIcon(cat);
    },
    [categoryMap, getOwnIcon]
  );

  const dirtyUpdates = useMemo(() => {
    const list: Array<{entryId: string; icon: string}> = [];
    for (const [entryId, icon] of Object.entries(drafts)) {
      const entry = entryMap.get(entryId);
      if (entry && entry.editable && icon !== (entry.icon ?? '')) {
        list.push({entryId, icon});
      }
    }
    return list;
  }, [drafts, entryMap]);

  const issueCount = useMemo(() => {
    let count = 0;
    for (const entry of entries) {
      const own = getOwnIcon(entry);
      if (own && validateIconString(own, assets).length > 0) count++;
    }
    return count;
  }, [assets, entries, getOwnIcon]);

  const selectedEntry = selectedId ? (entryMap.get(selectedId) ?? null) : null;
  const selectedOwnIcon = selectedEntry ? getOwnIcon(selectedEntry) : '';
  const selectedPreviewIcon = selectedEntry ? getPreviewIcon(selectedEntry) : '';
  const selectedDirty = selectedEntry ? isDirty(selectedEntry) : false;
  const selectedIssues = useMemo(
    () => (selectedEntry && selectedOwnIcon ? validateIconString(selectedOwnIcon, assets) : []),
    [assets, selectedEntry, selectedOwnIcon]
  );

  const parsedSelected = useMemo(() => parseIcon(selectedOwnIcon), [selectedOwnIcon]);
  const bgType: BgType = parsedSelected.background?.type ?? 'none';

  const setDraftIcon = useCallback(
    (entryId: string, nextIcon: string) => {
      const entry = entryMap.get(entryId);
      if (!entry || !entry.editable) return;
      setDrafts((prev) => {
        if (nextIcon === (entry.icon ?? '')) {
          if (!Object.prototype.hasOwnProperty.call(prev, entryId)) return prev;
          const copy = {...prev};
          delete copy[entryId];
          return copy;
        }
        return {...prev, [entryId]: nextIcon};
      });
    },
    [entryMap]
  );

  const updateStructured = useCallback(
    (nextBg: IconBackground | undefined, nextTexts: IconText[]) => {
      if (!selectedEntry) return;
      setDraftIcon(selectedEntry.entryId, formatIcon(nextBg, nextTexts));
    },
    [selectedEntry, setDraftIcon]
  );

  const saveUpdates = useCallback(
    async (updates: Array<{entryId: string; icon: string}>) => {
      if (updates.length === 0) return;
      setSaving(true);
      try {
        const res = await fetch('/__icon-manager/api/save', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({updates}),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.error || `HTTP ${res.status}`);
        }
        const data = body as SaveIconsResponse;
        setEntries(data.catalog.entries);
        setAssets(data.catalog.assets);
        setDrafts((prev) => {
          const next = {...prev};
          for (const u of updates) {
            if (next[u.entryId] === u.icon) {
              delete next[u.entryId];
            }
          }
          return next;
        });
        const fileList = data.filesModified.length > 0 ? data.filesModified.join(', ') : 'no file changes';
        messageApi.success(`Saved ${data.updated.length} icon(s): ${fileList}`);
      } catch (err) {
        messageApi.error(err instanceof Error ? err.message : String(err));
      } finally {
        setSaving(false);
      }
    },
    [messageApi]
  );

  const handleSaveSelected = useCallback(() => {
    if (!selectedEntry || !selectedDirty || !selectedEntry.editable) return;
    void saveUpdates([{entryId: selectedEntry.entryId, icon: selectedOwnIcon}]);
  }, [saveUpdates, selectedDirty, selectedEntry, selectedOwnIcon]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveSelected();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveSelected]);

  const handleReload = useCallback(async () => {
    setReloading(true);
    try {
      const res = await fetch('/__icon-manager/api/rebuild-icons', {method: 'POST'});
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const data = await res.json().catch(() => ({}));
      await reloadIconsStylesheet(typeof data?.rebuiltAt === 'number' ? data.rebuiltAt : Date.now());
      await fetchCatalog();
      messageApi.success('Rebuilt icons.css and reloaded catalog');
    } catch (err) {
      messageApi.error(err instanceof Error ? err.message : String(err));
    } finally {
      setReloading(false);
    }
  }, [fetchCatalog, messageApi]);

  const openUploadModal = useCallback(() => {
    const missing = selectedEntry ? getMissingSvgName(selectedOwnIcon, assets.svgIcons) : '';
    setUploadName(missing);
    setUploadSource(undefined);
    setUploadSourceDetected(false);
    setUploadSvg('');
    setUploadOverwrite(false);
    setUploadError(null);
    setUploadApplySelected(Boolean(selectedEntry?.editable));
    setUploadOpen(true);
  }, [assets.svgIcons, selectedEntry, selectedOwnIcon]);

  const submitSvgUpload = useCallback(
    async (params: {
      name: string;
      svg: string;
      source: SvgIconSource;
      overwrite: boolean;
      applyToSelected: boolean;
    }) => {
      const name = params.name.trim();
      const nameErr = validateSvgName(name);
      if (nameErr) {
        setUploadError(nameErr);
        return;
      }
      setUploading(true);
      setUploadError(null);
      try {
        const res = await fetch('/__icon-manager/api/upload-svg', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            name,
            svg: params.svg,
            source: params.source,
            overwrite: params.overwrite,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.error || `HTTP ${res.status}`);
        }
        const data = body as UploadSvgResponse;
        await reloadIconsStylesheet(data.rebuiltAt);
        setEntries(data.catalog.entries);
        setAssets(data.catalog.assets);
        if (params.applyToSelected && selectedEntry?.editable) {
          setDraftIcon(selectedEntry.entryId, formatIcon({type: 'svg', value: data.name}, parsedSelected.texts));
        }
        setUploadOpen(false);
        messageApi.success(`Uploaded ${data.file}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setUploadError(msg);
        messageApi.error(msg);
      } finally {
        setUploading(false);
      }
    },
    [messageApi, parsedSelected.texts, selectedEntry, setDraftIcon]
  );

  const uploadPreview = useMemo(() => {
    if (!uploadSvg.trim()) return {svg: '', error: null as string | null};
    const effectiveSource: SvgIconSource = uploadSource ?? detectSvgSource(uploadSvg) ?? 'fontawesome';
    try {
      return {svg: normalizeUploadedSvg(uploadSvg, effectiveSource), error: null as string | null};
    } catch (err) {
      return {svg: '', error: err instanceof Error ? err.message : String(err)};
    }
  }, [uploadSource, uploadSvg]);

  const uploadNameTrimmed = uploadName.trim();
  const uploadExists = Boolean(uploadNameTrimmed && assets.svgIcons.includes(uploadNameTrimmed));
  const uploadNameError = uploadNameTrimmed ? validateSvgName(uploadNameTrimmed) : null;

  const handleUploadSubmit = useCallback(() => {
    const err = validateSvgName(uploadNameTrimmed);
    if (err) {
      setUploadError(err);
      return;
    }
    if (!uploadSource) {
      setUploadError('Please select the SVG source (Font Awesome or Remix Icon).');
      return;
    }
    if (!uploadSvg.trim()) {
      setUploadError('Please paste raw <svg>...</svg> markup.');
      return;
    }
    if (uploadExists && !uploadOverwrite) {
      setUploadError(`SVG icon "${uploadNameTrimmed}.svg" already exists. Enable overwrite to replace it.`);
      return;
    }
    void submitSvgUpload({
      name: uploadNameTrimmed,
      svg: uploadSvg,
      source: uploadSource,
      overwrite: uploadOverwrite,
      applyToSelected: uploadApplySelected,
    });
  }, [submitSvgUpload, uploadApplySelected, uploadExists, uploadNameTrimmed, uploadOverwrite, uploadSource, uploadSvg]);

  const handleSvgPaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const pasted = e.clipboardData.getData('text');
      if (!pasted) return;
      setUploadError(null);
      const detected = detectSvgSource(pasted);
      const effectiveSource = uploadSource ?? detected ?? undefined;
      if (!uploadSource && detected) {
        setUploadSource(detected);
        setUploadSourceDetected(true);
      }
      if (!uploadAuto || !effectiveSource || validateSvgName(uploadNameTrimmed)) {
        return;
      }
      if (assets.svgIcons.includes(uploadNameTrimmed) && !uploadOverwrite) {
        return;
      }
      try {
        normalizeUploadedSvg(pasted, effectiveSource);
      } catch {
        return;
      }
      e.preventDefault();
      setUploadSvg(pasted);
      void submitSvgUpload({
        name: uploadNameTrimmed,
        svg: pasted,
        source: effectiveSource,
        overwrite: uploadOverwrite,
        applyToSelected: uploadApplySelected,
      });
    },
    [
      assets.svgIcons,
      submitSvgUpload,
      uploadApplySelected,
      uploadAuto,
      uploadNameTrimmed,
      uploadOverwrite,
      uploadSource,
    ]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (!showHidden && entry.hidden) return false;
      if (filter === 'functions' && entry.kind === 'category') return false;
      if (filter === 'categories' && entry.kind !== 'category') return false;
      if (filter === 'modified' && !isDirty(entry)) return false;
      if (filter === 'issues') {
        const own = getOwnIcon(entry);
        if (!own || validateIconString(own, assets).length === 0) return false;
      }
      if (!q) return true;
      const own = getOwnIcon(entry);
      return (
        entry.id.toLowerCase().includes(q) ||
        entry.name.toLowerCase().includes(q) ||
        entry.file.toLowerCase().includes(q) ||
        (entry.category ?? '').toLowerCase().includes(q) ||
        own.toLowerCase().includes(q)
      );
    });
  }, [assets, entries, filter, getOwnIcon, isDirty, search, showHidden]);

  const groupedEntries = useMemo(() => {
    if (groupBy === 'flat') {
      return [{key: 'all', label: `All (${filteredEntries.length})`, items: filteredEntries}];
    }
    const groups = new Map<string, IconEntry[]>();
    for (const entry of filteredEntries) {
      const key =
        groupBy === 'package'
          ? entry.packageName
          : entry.kind === 'category'
            ? entry.id.replace(/:$/, '')
            : entry.category || entry.libraryId || 'other';
      const list = groups.get(key) ?? [];
      list.push(entry);
      groups.set(key, list);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, items]) => ({key, label: key, items}));
  }, [filteredEntries, groupBy]);

  const filteredSvgAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return q ? assets.svgIcons.filter((name) => name.toLowerCase().includes(q)) : assets.svgIcons;
  }, [assetSearch, assets.svgIcons]);

  const filteredAntdAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return q ? assets.antdIcons.filter((name) => name.toLowerCase().includes(q)) : assets.antdIcons;
  }, [assetSearch, assets.antdIcons]);

  const handleBgTypeChange = (nextType: BgType) => {
    if (!selectedEntry) return;
    if (nextType === 'none') {
      updateStructured(undefined, parsedSelected.texts);
    } else if (nextType === 'svg') {
      const value =
        parsedSelected.background?.type === 'svg' ? parsedSelected.background.value : (assets.svgIcons[0] ?? 'clock');
      updateStructured({type: 'svg', value}, parsedSelected.texts);
    } else if (nextType === 'antd') {
      const value =
        parsedSelected.background?.type === 'antd'
          ? parsedSelected.background.value
          : (assets.antdIcons[0] ?? 'ant-design');
      updateStructured({type: 'antd', value}, parsedSelected.texts);
    } else {
      const value = parsedSelected.background?.type === 'path' ? parsedSelected.background.value : 'M12 12H84V84H12Z';
      updateStructured({type: 'path', value}, parsedSelected.texts);
    }
  };

  const handleUpdateTextLayer = (index: number, patch: Partial<IconText>) => {
    const nextTexts = parsedSelected.texts.map((layer, i) => (i === index ? {...layer, ...patch} : layer));
    updateStructured(parsedSelected.background, nextTexts);
  };

  const handleAddTextLayer = () => {
    const nextTexts: IconText[] = [...parsedSelected.texts, {text: 'A', position: '', fontSize: 18, offsetY: 0}];
    updateStructured(parsedSelected.background, nextTexts);
  };

  const handleRemoveTextLayer = (index: number) => {
    const nextTexts = parsedSelected.texts.filter((_, i) => i !== index);
    updateStructured(parsedSelected.background, nextTexts);
  };

  const handleMoveTextLayer = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= parsedSelected.texts.length) return;
    const nextTexts = [...parsedSelected.texts];
    const [moved] = nextTexts.splice(index, 1);
    nextTexts.splice(target, 0, moved);
    updateStructured(parsedSelected.background, nextTexts);
  };

  const disabledEdit = !selectedEntry || !selectedEntry.editable;

  return (
    <ConfigProvider theme={darkMode ? darkTheme : theme}>
      {contextHolder}
      <div className="im-root">
        <header className="im-header">
          <div className="im-title">
            <span>Function Icon Manager</span>
            <span className="im-badge-dev">DEV</span>
          </div>
          <div className="im-stats">
            <span>{entries.length} entries</span>
            <span>·</span>
            <span>{dirtyUpdates.length} modified</span>
            <span>·</span>
            <span style={issueCount > 0 ? {color: '#ff4d4f'} : undefined}>{issueCount} issues</span>
          </div>
          <div className="im-toolbar">
            <Input
              className="im-search"
              size="small"
              allowClear
              placeholder="Search id, name, file, icon…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Segmented<FilterMode>
              size="small"
              value={filter}
              onChange={setFilter}
              options={[
                {label: 'All', value: 'all'},
                {label: 'Functions', value: 'functions'},
                {label: 'Categories', value: 'categories'},
                {label: `Issues (${issueCount})`, value: 'issues'},
                {label: `Modified (${dirtyUpdates.length})`, value: 'modified'},
              ]}
            />
            <Select<GroupMode>
              size="small"
              value={groupBy}
              onChange={setGroupBy}
              style={{width: 112}}
              options={[
                {label: 'By Category', value: 'category'},
                {label: 'By Package', value: 'package'},
                {label: 'Flat', value: 'flat'},
              ]}
            />
            <Space size={4}>
              <Switch size="small" checked={showHidden} onChange={setShowHidden} />
              <span style={{fontSize: 12}}>Hidden</span>
            </Space>
            <Button
              size="small"
              type="primary"
              disabled={dirtyUpdates.length === 0 || saving}
              loading={saving}
              onClick={() => void saveUpdates(dirtyUpdates)}
            >
              Save All ({dirtyUpdates.length})
            </Button>
            <Button size="small" loading={reloading} onClick={() => void handleReload()}>
              Rebuild Icons
            </Button>
            <Button size="small" onClick={openUploadModal}>
              + Upload SVG
            </Button>
            <Button size="small" onClick={() => setDarkMode((d) => !d)}>
              {darkMode ? 'Light' : 'Dark'}
            </Button>
          </div>
        </header>

        <div className="im-body">
          <main className="im-catalog">
            {loadError ? (
              <Alert type="error" showIcon title="Failed to load icon catalog" description={loadError} />
            ) : loading ? (
              <div className="im-inspector-empty">Scanning TypeScript source files…</div>
            ) : filteredEntries.length === 0 ? (
              <div className="im-inspector-empty">No matching entries.</div>
            ) : (
              groupedEntries.map((group) => (
                <section key={group.key} className="im-group">
                  <div className="im-group-header">
                    <span>{group.label}</span>
                    <span>({group.items.length})</span>
                  </div>
                  <div className="im-grid">
                    {group.items.map((entry) => {
                      const own = getOwnIcon(entry);
                      const previewIcon = getPreviewIcon(entry);
                      const dirty = isDirty(entry);
                      const hasIssue = Boolean(own && validateIconString(own, assets).length > 0);
                      const classes = ['im-card'];
                      if (entry.entryId === selectedId) classes.push('is-selected');
                      if (dirty) classes.push('is-dirty');
                      else if (hasIssue) classes.push('is-issue');
                      if (entry.hidden) classes.push('is-hidden');
                      return (
                        <button
                          key={entry.entryId}
                          type="button"
                          className={classes.join(' ')}
                          onClick={() => setSelectedId(entry.entryId)}
                        >
                          <div className="im-card-icon">
                            <TIcon
                              icon={previewIcon}
                              style={{'--ticl-block-color': `#${entry.resolvedColor}`} as React.CSSProperties}
                            />
                          </div>
                          <div className="im-card-meta">
                            <div className="im-card-title">
                              <span className="im-card-id">{entry.id}</span>
                              {dirty ? <span className="im-dot is-dirty" title="Unsaved changes" /> : null}
                              {hasIssue ? <span className="im-dot is-issue" title="Icon issue" /> : null}
                            </div>
                            <div className="im-card-sub">
                              {own ? own : previewIcon ? `(inherited) ${previewIcon}` : '(empty)'}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </main>

          <aside className="im-inspector">
            {!selectedEntry ? (
              <div className="im-inspector-empty">Select a function or category to inspect and edit its icon.</div>
            ) : (
              <>
                <div>
                  <div className="im-meta-head">
                    <div className="im-meta-id">{selectedEntry.id}</div>
                    <div className="im-meta-tags">
                      <Tag>{selectedEntry.kind}</Tag>
                      {selectedEntry.hidden ? <Tag>hidden</Tag> : null}
                      {!selectedEntry.editable ? <Tag color="orange">read-only</Tag> : null}
                      {selectedDirty ? <Tag color="gold">modified</Tag> : null}
                    </div>
                  </div>
                  <div className="im-meta-location">
                    <span>
                      {selectedEntry.file}:{selectedEntry.line}
                    </span>
                    <span className="im-color-swatch">
                      <span className="im-color-box" style={{backgroundColor: `#${selectedEntry.resolvedColor}`}} />
                      <span>#{selectedEntry.resolvedColor}</span>
                      {!selectedEntry.color ? <span>(inherited)</span> : null}
                    </span>
                  </div>
                </div>

                {!selectedEntry.editable ? (
                  <Alert
                    type="warning"
                    showIcon
                    title="Read-only icon definition"
                    description={selectedEntry.readonlyReason ?? 'This icon cannot be automatically updated.'}
                  />
                ) : null}

                <section className="im-section">
                  <div className="im-section-header">
                    <span>Live Preview</span>
                    <Space size={4}>
                      <Switch size="small" checked={showGrid} onChange={setShowGrid} />
                      <span style={{fontWeight: 400, fontSize: 11}}>Grid</span>
                    </Space>
                  </div>
                  <div className="im-preview-stage">
                    {([1, 2, 4] as const).map((scale) => (
                      <div key={scale} className="im-preview-item">
                        <div
                          className={`im-scale-box${showGrid && scale >= 2 ? ' with-grid' : ''}`}
                          style={{
                            width: 24 * scale,
                            height: 24 * scale,
                            backgroundColor: `#${selectedEntry.resolvedColor}`,
                          }}
                        >
                          <div style={{transform: `scale(${scale})`, transformOrigin: 'center'}}>
                            <TIcon
                              icon={selectedPreviewIcon}
                              style={{'--ticl-block-color': `#${selectedEntry.resolvedColor}`} as React.CSSProperties}
                            />
                          </div>
                        </div>
                        <span>
                          {scale}× ({24 * scale}px)
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="im-preview-stage" style={{paddingTop: 0}}>
                    <div className="im-preview-item">
                      <div className="im-pill-preview">
                        <div
                          className="ticl-e-func-view"
                          style={{'--ticl-block-color': `#${selectedEntry.resolvedColor}`} as React.CSSProperties}
                        >
                          <TIcon icon={selectedPreviewIcon} />
                          <div className="ticl-e-func-name">{selectedEntry.name}</div>
                        </div>
                      </div>
                      <span>Function Pill</span>
                    </div>
                    {selectedEntry.kind === 'category' ? (
                      <div className="im-preview-item">
                        <div className="im-folder-preview">
                          <FolderGlyph color={selectedEntry.resolvedColor} />
                          <TIcon icon={selectedPreviewIcon} />
                        </div>
                        <span>Category Folder</span>
                      </div>
                    ) : null}
                  </div>
                  {!selectedOwnIcon && selectedPreviewIcon ? (
                    <div style={{fontSize: 11, opacity: 0.7}}>
                      No own icon defined; previewing inherited category icon: <code>{selectedPreviewIcon}</code>
                    </div>
                  ) : null}
                  {selectedIssues.map((issue, idx) => (
                    <Alert key={idx} type="error" showIcon title={issue} />
                  ))}
                </section>

                <section className="im-section">
                  <div className="im-section-header">
                    <span>Icon String</span>
                    {!selectedEntry.hasIconProp ? (
                      <span style={{fontWeight: 400, fontSize: 11}}>Will insert icon property on save</span>
                    ) : null}
                  </div>
                  <Input
                    value={selectedOwnIcon}
                    disabled={disabledEdit}
                    placeholder={selectedPreviewIcon ? `Inherited: ${selectedPreviewIcon}` : 'e.g. svg:clock  b9:ui'}
                    style={{fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'}}
                    onChange={(e) => setDraftIcon(selectedEntry.entryId, e.target.value)}
                    onPressEnter={handleSaveSelected}
                  />
                  <div className="im-raw-actions">
                    <Button
                      size="small"
                      type="primary"
                      disabled={disabledEdit || !selectedDirty || saving}
                      loading={saving}
                      onClick={handleSaveSelected}
                    >
                      Save
                    </Button>
                    <Button
                      size="small"
                      disabled={!selectedDirty}
                      onClick={() => setDraftIcon(selectedEntry.entryId, selectedEntry.icon ?? '')}
                    >
                      Revert
                    </Button>
                    <Button
                      size="small"
                      disabled={disabledEdit || selectedOwnIcon === ''}
                      onClick={() => setDraftIcon(selectedEntry.entryId, '')}
                    >
                      Clear
                    </Button>
                  </div>
                </section>

                <section className="im-section">
                  <div className="im-section-header">
                    <span>Background</span>
                    <Segmented<BgType>
                      size="small"
                      disabled={disabledEdit}
                      value={bgType}
                      onChange={handleBgTypeChange}
                      options={[
                        {label: 'None', value: 'none'},
                        {label: 'SVG', value: 'svg'},
                        {label: 'Antd', value: 'antd'},
                        {label: 'Path', value: 'path'},
                      ]}
                    />
                  </div>
                  {bgType === 'svg' ? (
                    <>
                      <div style={{display: 'flex', gap: 6}}>
                        <Input
                          size="small"
                          allowClear
                          placeholder={`Filter ${assets.svgIcons.length} SVG assets…`}
                          value={assetSearch}
                          onChange={(e) => setAssetSearch(e.target.value)}
                        />
                        <Button size="small" onClick={openUploadModal}>
                          + Paste / Upload SVG
                        </Button>
                      </div>
                      <div className="im-asset-grid">
                        {filteredSvgAssets.map((name) => {
                          const active = parsedSelected.background?.value === name;
                          return (
                            <button
                              key={name}
                              type="button"
                              disabled={disabledEdit}
                              className={`im-asset-btn${active ? ' is-active' : ''}`}
                              title={`svg:${name}`}
                              onClick={() => updateStructured({type: 'svg', value: name}, parsedSelected.texts)}
                            >
                              <TIcon
                                icon={`svg:${name}`}
                                style={{'--ticl-block-color': `#${selectedEntry.resolvedColor}`} as React.CSSProperties}
                              />
                              <span className="im-asset-label">{name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : null}
                  {bgType === 'antd' ? (
                    <>
                      <Input
                        size="small"
                        allowClear
                        placeholder={`Filter ${assets.antdIcons.length} Antd icons…`}
                        value={assetSearch}
                        onChange={(e) => setAssetSearch(e.target.value)}
                      />
                      <div className="im-asset-grid">
                        {filteredAntdAssets.map((name) => {
                          const active = parsedSelected.background?.value === name;
                          return (
                            <button
                              key={name}
                              type="button"
                              disabled={disabledEdit}
                              className={`im-asset-btn${active ? ' is-active' : ''}`}
                              title={`antd:${name}`}
                              onClick={() => updateStructured({type: 'antd', value: name}, parsedSelected.texts)}
                            >
                              <TIcon
                                icon={`antd:${name}`}
                                style={{'--ticl-block-color': `#${selectedEntry.resolvedColor}`} as React.CSSProperties}
                              />
                              <span className="im-asset-label">{name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : null}
                  {bgType === 'path' ? (
                    <Input.TextArea
                      rows={3}
                      disabled={disabledEdit}
                      value={parsedSelected.background?.value ?? ''}
                      placeholder="SVG path d data (viewBox 0 0 96 96, use single spaces)"
                      style={{fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'}}
                      onChange={(e) =>
                        updateStructured(
                          {type: 'path', value: e.target.value.replace(/ {2,}/g, ' ')},
                          parsedSelected.texts
                        )
                      }
                    />
                  ) : null}
                </section>

                <section className="im-section">
                  <div className="im-section-header">
                    <span>Text Layers ({parsedSelected.texts.length})</span>
                    <Button size="small" disabled={disabledEdit} onClick={handleAddTextLayer}>
                      + Add Layer
                    </Button>
                  </div>
                  {parsedSelected.texts.length === 0 ? (
                    <div style={{fontSize: 12, opacity: 0.55}}>No text layers.</div>
                  ) : (
                    parsedSelected.texts.map((layer, index) => (
                      <div key={index} className="im-layer-card">
                        <div className="im-layer-head">
                          <span>Layer {index + 1}</span>
                          <Space size={4}>
                            <Button
                              size="small"
                              disabled={disabledEdit || index === 0}
                              onClick={() => handleMoveTextLayer(index, -1)}
                            >
                              ↑
                            </Button>
                            <Button
                              size="small"
                              disabled={disabledEdit || index === parsedSelected.texts.length - 1}
                              onClick={() => handleMoveTextLayer(index, 1)}
                            >
                              ↓
                            </Button>
                            <Button
                              size="small"
                              danger
                              disabled={disabledEdit}
                              onClick={() => handleRemoveTextLayer(index)}
                            >
                              ×
                            </Button>
                          </Space>
                        </div>
                        <div className="im-layer-controls">
                          <div className="im-pos-grid">
                            {POSITIONS.map((pos) => (
                              <button
                                key={pos.value || 'center'}
                                type="button"
                                disabled={disabledEdit}
                                className={`im-pos-btn${layer.position === pos.value ? ' is-active' : ''}`}
                                onClick={() => handleUpdateTextLayer(index, {position: pos.value})}
                              >
                                {pos.label}
                              </button>
                            ))}
                          </div>
                          <div className="im-layer-right">
                            <Input
                              size="small"
                              disabled={disabledEdit}
                              value={layer.text}
                              placeholder="Text"
                              onChange={(e) => handleUpdateTextLayer(index, {text: e.target.value})}
                            />
                            <div className="im-size-row">
                              <Slider
                                style={{flex: 1}}
                                min={6}
                                max={28}
                                step={1}
                                disabled={disabledEdit}
                                value={layer.fontSize}
                                onChange={(val: number) => handleUpdateTextLayer(index, {fontSize: val})}
                              />
                              <InputNumber
                                size="small"
                                min={1}
                                max={64}
                                disabled={disabledEdit}
                                value={layer.fontSize}
                                style={{width: 58}}
                                onChange={(val) => {
                                  if (typeof val === 'number' && val > 0) {
                                    handleUpdateTextLayer(index, {fontSize: val});
                                  }
                                }}
                              />
                            </div>
                            <div className="im-size-row">
                              <span style={{fontSize: 11, opacity: 0.65, width: 12}}>Y</span>
                              <Slider
                                style={{flex: 1}}
                                min={-8}
                                max={8}
                                step={0.5}
                                disabled={disabledEdit}
                                value={layer.offsetY}
                                onChange={(val: number) => handleUpdateTextLayer(index, {offsetY: val})}
                              />
                              <InputNumber
                                size="small"
                                min={-16}
                                max={16}
                                step={0.5}
                                disabled={disabledEdit}
                                value={layer.offsetY}
                                style={{width: 58}}
                                onChange={(val) => {
                                  if (typeof val === 'number' && Number.isFinite(val)) {
                                    handleUpdateTextLayer(index, {offsetY: val});
                                  }
                                }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="im-symbols">
                          {QUICK_SYMBOLS.map((sym) => (
                            <button
                              key={sym}
                              type="button"
                              disabled={disabledEdit}
                              className="im-symbol-btn"
                              onClick={() => handleUpdateTextLayer(index, {text: layer.text + sym})}
                            >
                              {sym}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </section>
              </>
            )}
          </aside>
        </div>

        <Modal
          title="Upload / Paste SVG Icon"
          open={uploadOpen}
          width={560}
          okText="Upload SVG"
          confirmLoading={uploading}
          onOk={handleUploadSubmit}
          onCancel={() => {
            if (!uploading) setUploadOpen(false);
          }}
        >
          <div className="im-upload-form">
            <div className="im-upload-field">
              <div className="im-upload-label">
                <span>Icon Name</span>
                {uploadNameTrimmed ? (
                  <span style={{fontWeight: 400, opacity: 0.7}}>
                    icons/functions/{uploadSource ?? '<source>'}/{uploadNameTrimmed}.svg
                  </span>
                ) : null}
              </div>
              <Input
                placeholder="e.g. upload, database, arrow-right"
                value={uploadName}
                onChange={(e) => {
                  setUploadName(e.target.value);
                  setUploadError(null);
                }}
                onPressEnter={handleUploadSubmit}
                status={uploadNameError ? 'error' : undefined}
              />
              {uploadNameError ? <div style={{color: '#ff4d4f', fontSize: 12}}>{uploadNameError}</div> : null}
              {uploadExists ? (
                <Alert
                  type="warning"
                  showIcon
                  title={`"${uploadNameTrimmed}.svg" already exists. Enable overwrite below to replace it.`}
                />
              ) : null}
            </div>

            <div className="im-upload-field">
              <div className="im-upload-label">
                <span>Source (License)</span>
                {uploadSourceDetected ? <Tag color="blue">detected</Tag> : null}
              </div>
              <Select<SvgIconSource>
                placeholder="Select SVG source…"
                value={uploadSource}
                onChange={(val) => {
                  setUploadSource(val);
                  setUploadSourceDetected(false);
                  setUploadError(null);
                }}
                options={[
                  {label: 'Font Awesome (CC BY 4.0)', value: 'fontawesome'},
                  {label: 'Remix Icon (Apache 2.0)', value: 'remixicon'},
                ]}
              />
            </div>

            <div className="im-upload-field">
              <div className="im-upload-label">
                <span>Raw SVG</span>
              </div>
              <Input.TextArea
                rows={5}
                value={uploadSvg}
                onPaste={handleSvgPaste}
                onChange={(e) => {
                  const next = e.target.value;
                  setUploadSvg(next);
                  setUploadError(null);
                  if (!uploadSource) {
                    const detected = detectSvgSource(next);
                    if (detected) {
                      setUploadSource(detected);
                      setUploadSourceDetected(true);
                    }
                  }
                }}
                placeholder="Paste raw <svg>...</svg> here — auto-uploads once name and source are set"
                style={{fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace', fontSize: 12}}
              />
            </div>

            {uploadPreview.error ? <Alert type="error" showIcon title={uploadPreview.error} /> : null}
            {uploadError ? <Alert type="error" showIcon title={uploadError} /> : null}

            {uploadPreview.svg ? (
              <div className="im-upload-preview">
                <div
                  className="im-upload-preview-svg"
                  style={{
                    width: 24,
                    height: 24,
                    backgroundColor: `#${selectedEntry?.resolvedColor ?? '4af'}`,
                    backgroundImage: svgBackground(uploadPreview.svg.replaceAll('currentColor', 'white')),
                  }}
                />
                <div
                  className="im-upload-preview-svg"
                  style={{
                    width: 48,
                    height: 48,
                    backgroundColor: `#${selectedEntry?.resolvedColor ?? '4af'}`,
                    backgroundImage: svgBackground(uploadPreview.svg.replaceAll('currentColor', 'white')),
                  }}
                />
                <div className="im-upload-license">
                  {uploadSource
                    ? `Saved to icons/functions/${uploadSource}/${uploadNameTrimmed || '<name>'}.svg (comments stripped; license in icons/functions/${uploadSource}/LICENSE).`
                    : 'Select Font Awesome or Remix Icon to choose the destination folder and license.'}
                </div>
              </div>
            ) : null}

            <div className="im-upload-options">
              <Checkbox checked={uploadAuto} onChange={(e) => setUploadAuto(e.target.checked)}>
                Auto-upload on paste
              </Checkbox>
              <Checkbox
                checked={uploadApplySelected}
                disabled={!selectedEntry?.editable}
                onChange={(e) => setUploadApplySelected(e.target.checked)}
              >
                {selectedEntry
                  ? `Apply svg:${uploadNameTrimmed || '<name>'} to ${selectedEntry.id}`
                  : 'Apply to selected entry'}
              </Checkbox>
              {uploadExists ? (
                <Checkbox checked={uploadOverwrite} onChange={(e) => setUploadOverwrite(e.target.checked)}>
                  Overwrite existing {uploadNameTrimmed}.svg
                </Checkbox>
              ) : null}
            </div>
          </div>
        </Modal>
      </div>
    </ConfigProvider>
  );
}
