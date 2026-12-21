export type IconEntryKind = 'function' | 'category' | 'client';

export interface IconEntry {
  entryId: string;
  id: string;
  name: string;
  kind: IconEntryKind;
  libraryId?: string;
  category?: string;
  packageName: string;
  file: string;
  line: number;
  icon?: string;
  hasIconProp: boolean;
  color?: string;
  resolvedColor: string;
  resolvedIcon: string;
  inheritedIcon: boolean;
  hidden: boolean;
  editable: boolean;
  readonlyReason?: string;
  issues: string[];
}

export interface IconAssets {
  svgIcons: string[];
  antdIcons: string[];
}

export interface IconCatalogResponse {
  entries: IconEntry[];
  assets: IconAssets;
}

export interface SaveIconUpdate {
  entryId: string;
  icon: string;
}

export interface SaveIconsRequest {
  updates: SaveIconUpdate[];
}

export interface SaveIconsResponse {
  updated: IconEntry[];
  filesModified: string[];
  catalog: IconCatalogResponse;
}

export type SvgIconSource = 'fontawesome' | 'remixicon';

export interface UploadSvgRequest {
  name: string;
  svg: string;
  source: SvgIconSource;
  overwrite?: boolean;
}

export interface UploadSvgResponse {
  name: string;
  file: string;
  svg: string;
  rebuiltAt: number;
  catalog: IconCatalogResponse;
}
