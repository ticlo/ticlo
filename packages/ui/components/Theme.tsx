import React, {useMemo} from 'react';
import {
  ConfigProvider,
  theme as antdTheme,
  type ConfigProviderProps,
  type MappingAlgorithm,
  type ThemeConfig,
} from 'antd';
import type {SizeType} from 'antd/es/config-provider/SizeContext.js';
import type {CSPConfig, DirectionType, PopupOverflow} from 'antd/es/config-provider/context.js';
import type {Locale} from 'antd/es/locale/index.js';
import enUS from 'antd/es/locale/en_US.js';
import zhCN from 'antd/es/locale/zh_CN.js';
import {defaultConfigs, globalFunctions, type PropDesc} from '@ticlo/core';
import {useBlockProps} from '@ticlo/react';
import {UiValues, renderUiNode} from '../util/UiValues.ts';
import {addonMetaKey, cloneWithAddonProps, type UiAddonProps} from '../util/addons.tsx';
import {mergeUiProps, uiBlockSlot, uiNativePropsProperty} from '../util/props.ts';
import {useUiOptional} from '../util/useUiOptional.ts';

const themeAlgorithms = ['default', 'dark', 'compact'] as const;
const componentSizes = ['small', 'medium', 'large'] as const;
const componentVariants = ['outlined', 'borderless', 'filled', 'underlined'] as const;
const directionTypes = ['ltr', 'rtl'] as const;
const popupOverflows = ['viewport', 'scroll'] as const;
const popupContainers = ['body', 'parent', 'trigger'] as const;
const builtInLocaleNames = ['en_US', 'zh_CN'] as const;

const algorithmMap: Record<string, MappingAlgorithm> = {
  default: antdTheme.defaultAlgorithm,
  dark: antdTheme.darkAlgorithm,
  compact: antdTheme.compactAlgorithm,
};

const enLocale = enUS as unknown as Locale;
const zhLocale = zhCN as unknown as Locale;

const localeRegistry = new Map<string, Locale>([
  ['en_US', enLocale],
  ['en-US', enLocale],
  ['en', enLocale],
  ['zh_CN', zhLocale],
  ['zh-CN', zhLocale],
  ['zh', zhLocale],
]);

export function registerUiLocales(locales: Record<string, Locale>) {
  for (const [name, locale] of Object.entries(locales)) {
    if (name && locale) localeRegistry.set(name, locale);
  }
}

export function unregisterUiLocales(names: string[]) {
  for (const name of names) {
    localeRegistry.delete(name);
  }
}

export function getUiLocaleNames(): string[] {
  return [...localeRegistry.keys()];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function resolveAlgorithm(input: unknown): ThemeConfig['algorithm'] {
  if (typeof input === 'function') return input as MappingAlgorithm;
  if (typeof input === 'string') return algorithmMap[input];
  if (Array.isArray(input)) {
    const resolved: MappingAlgorithm[] = [];
    for (const item of input) {
      if (typeof item === 'function') {
        resolved.push(item as MappingAlgorithm);
      } else if (typeof item === 'string' && algorithmMap[item]) {
        resolved.push(algorithmMap[item]);
      }
    }
    return resolved.length ? resolved : undefined;
  }
  return undefined;
}

function normalizeCssVar(value: unknown): ThemeConfig['cssVar'] {
  if (value === true) return {} as ThemeConfig['cssVar'];
  return isPlainObject(value) ? (value as ThemeConfig['cssVar']) : undefined;
}

function normalizeComponentsConfig(...sources: unknown[]): ThemeConfig['components'] | undefined {
  let merged: Record<string, unknown> | undefined;
  for (const source of sources) {
    if (!isPlainObject(source)) continue;
    merged ??= {};
    for (const [compName, compVal] of Object.entries(source)) {
      if (!isPlainObject(compVal)) {
        merged[compName] = compVal;
        continue;
      }
      const prevComp = isPlainObject(merged[compName]) ? (merged[compName] as Record<string, unknown>) : undefined;
      const nextComp: Record<string, unknown> = {...prevComp, ...compVal};
      if (nextComp.algorithm !== undefined && typeof nextComp.algorithm !== 'boolean') {
        const mapped = resolveAlgorithm(nextComp.algorithm);
        if (mapped !== undefined) {
          nextComp.algorithm = mapped;
        } else {
          delete nextComp.algorithm;
        }
      }
      merged[compName] = nextComp;
    }
  }
  return merged as ThemeConfig['components'] | undefined;
}

const themePropMap = {
  algorithm: {value: UiValues.any},
  colorPrimary: {value: UiValues.optionalString},
  themeConfig: {value: UiValues.optionalObject},
  borderRadius: {value: UiValues.optionalNumber},
  componentSize: {value: UiValues.optionalSelect, options: componentSizes},
  componentDisabled: {value: UiValues.optionalBoolean},
  variant: {value: UiValues.optionalSelect, options: componentVariants},
  direction: {value: UiValues.optionalSelect, options: directionTypes},
  locale: {value: UiValues.any},
};

const themeOptionalMap = {
  token: {value: UiValues.optionalObject},
  components: {value: UiValues.optionalObject},
  inherit: {value: UiValues.optionalBoolean},
  hashed: {value: UiValues.optionalBoolean},
  cssVar: {value: UiValues.any},
  zeroRuntime: {value: UiValues.optionalBoolean},
  virtual: {value: UiValues.optionalBoolean},
  popupMatchSelectWidth: {value: UiValues.optionalBoolean},
  popupOverflow: {value: UiValues.optionalSelect, options: popupOverflows},
  wave: {value: UiValues.any},
  renderEmpty: {value: UiValues.any},
  popupContainer: {value: UiValues.optionalString},
  prefixCls: {value: UiValues.optionalString},
  iconPrefixCls: {value: UiValues.optionalString},
  csp: {value: UiValues.optionalObject},
};

const themeOmitKeys = new Set(['children', 'ref']);

export function ThemeAddon({block, children, ref: _externalRef, ...rest}: UiAddonProps) {
  const {
    algorithm,
    colorPrimary,
    themeConfig: rawThemeConfig,
    borderRadius,
    componentSize,
    componentDisabled,
    variant,
    direction,
    locale,
  } = useBlockProps(block, themePropMap);
  const {
    optional: {
      token,
      components,
      inherit,
      hashed,
      cssVar,
      zeroRuntime,
      virtual,
      popupMatchSelectWidth,
      popupOverflow,
      wave,
      renderEmpty,
      popupContainer,
      prefixCls,
      iconPrefixCls,
      csp,
    },
    nativeProps,
  } = useUiOptional(block, themeOptionalMap);

  const nativeTheme = isPlainObject(nativeProps?.theme) ? (nativeProps.theme as ThemeConfig) : undefined;

  const themeConfig = useMemo<ThemeConfig | undefined>(() => {
    const resolvedAlgorithm =
      resolveAlgorithm(algorithm) ??
      resolveAlgorithm(rawThemeConfig?.algorithm) ??
      resolveAlgorithm(nativeTheme?.algorithm);
    const nativeToken = isPlainObject(nativeTheme?.token) ? nativeTheme.token : undefined;
    const rawToken = isPlainObject(rawThemeConfig?.token) ? rawThemeConfig.token : undefined;
    const mergedToken =
      nativeToken || rawToken || token || colorPrimary !== undefined || borderRadius !== undefined
        ? {
            ...nativeToken,
            ...rawToken,
            ...token,
            ...(colorPrimary !== undefined ? {colorPrimary} : undefined),
            ...(borderRadius !== undefined ? {borderRadius} : undefined),
          }
        : undefined;
    const mergedComponents = normalizeComponentsConfig(nativeTheme?.components, rawThemeConfig?.components, components);
    const resolvedInherit =
      inherit ??
      (typeof rawThemeConfig?.inherit === 'boolean' ? rawThemeConfig.inherit : undefined) ??
      nativeTheme?.inherit;
    const resolvedHashed =
      hashed ??
      (typeof rawThemeConfig?.hashed === 'boolean' ? rawThemeConfig.hashed : undefined) ??
      nativeTheme?.hashed;
    const resolvedCssVar =
      normalizeCssVar(cssVar) ?? normalizeCssVar(rawThemeConfig?.cssVar) ?? normalizeCssVar(nativeTheme?.cssVar);
    const resolvedZeroRuntime =
      zeroRuntime ??
      (typeof rawThemeConfig?.zeroRuntime === 'boolean' ? rawThemeConfig.zeroRuntime : undefined) ??
      nativeTheme?.zeroRuntime;

    if (
      !nativeTheme &&
      !rawThemeConfig &&
      resolvedAlgorithm === undefined &&
      mergedToken === undefined &&
      mergedComponents === undefined &&
      resolvedInherit === undefined &&
      resolvedHashed === undefined &&
      resolvedCssVar === undefined &&
      resolvedZeroRuntime === undefined
    ) {
      return undefined;
    }

    const result: Record<string, unknown> = {
      ...nativeTheme,
      ...rawThemeConfig,
    };
    if (resolvedAlgorithm !== undefined) result.algorithm = resolvedAlgorithm;
    else delete result.algorithm;
    if (mergedToken !== undefined) result.token = mergedToken;
    else delete result.token;
    if (mergedComponents !== undefined) result.components = mergedComponents;
    else delete result.components;
    if (resolvedInherit !== undefined) result.inherit = resolvedInherit;
    else delete result.inherit;
    if (resolvedHashed !== undefined) result.hashed = resolvedHashed;
    else delete result.hashed;
    if (resolvedCssVar !== undefined) result.cssVar = resolvedCssVar;
    else delete result.cssVar;
    if (resolvedZeroRuntime !== undefined) result.zeroRuntime = resolvedZeroRuntime;
    else delete result.zeroRuntime;

    return result as ThemeConfig;
  }, [
    nativeTheme,
    rawThemeConfig,
    algorithm,
    token,
    colorPrimary,
    borderRadius,
    components,
    inherit,
    hashed,
    cssVar,
    zeroRuntime,
  ]);

  const resolvedLocale = useMemo<Locale | undefined>(() => {
    if (typeof locale === 'string') return localeRegistry.get(locale);
    if (isPlainObject(locale)) return locale as unknown as Locale;
    return undefined;
  }, [locale]);

  const renderEmptyFn = useMemo<ConfigProviderProps['renderEmpty']>(() => {
    if (typeof renderEmpty === 'function') return renderEmpty as ConfigProviderProps['renderEmpty'];
    if (renderEmpty !== undefined) return () => renderUiNode(renderEmpty);
    return undefined;
  }, [renderEmpty]);

  const getPopupContainerFn = useMemo<ConfigProviderProps['getPopupContainer']>(() => {
    if (!popupContainer) return undefined;
    if (popupContainer === 'body') return () => document.body;
    if (popupContainer === 'parent') return (node) => node?.parentElement || document.body;
    if (popupContainer === 'trigger') return (node) => node || document.body;
    return () => document.querySelector<HTMLElement>(popupContainer) || document.body;
  }, [popupContainer]);

  const resolvedWave = useMemo<ConfigProviderProps['wave']>(() => {
    if (typeof wave === 'boolean') return {disabled: !wave};
    if (isPlainObject(wave)) return wave as ConfigProviderProps['wave'];
    return undefined;
  }, [wave]);

  const shortcuts: Record<string, unknown> = {
    theme: themeConfig,
    componentSize: componentSize as SizeType | undefined,
    componentDisabled,
    variant: variant as ConfigProviderProps['variant'],
    direction: direction as DirectionType | undefined,
    locale: resolvedLocale,
    virtual,
    popupMatchSelectWidth,
    popupOverflow: popupOverflow as PopupOverflow | undefined,
    wave: resolvedWave,
    renderEmpty: renderEmptyFn,
    getPopupContainer: getPopupContainerFn,
    prefixCls,
    iconPrefixCls,
    csp: csp as CSPConfig | undefined,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {omitKeys: themeOmitKeys});

  return (
    <ConfigProvider {...(mergedProps as ConfigProviderProps)}>{cloneWithAddonProps(children, rest)}</ConfigProvider>
  );
}

const themeOptional: Record<string, PropDesc> = {
  token: {name: 'token', type: 'object'},
  components: {name: 'components', type: 'object'},
  inherit: {name: 'inherit', type: 'toggle', default: true},
  hashed: {name: 'hashed', type: 'toggle', default: true},
  cssVar: {name: 'cssVar', type: 'any', types: ['toggle', 'object']},
  zeroRuntime: {name: 'zeroRuntime', type: 'toggle'},
  virtual: {name: 'virtual', type: 'toggle', default: true},
  popupMatchSelectWidth: {name: 'popupMatchSelectWidth', type: 'toggle'},
  popupOverflow: {name: 'popupOverflow', type: 'select', options: popupOverflows},
  wave: {name: 'wave', type: 'any', types: ['toggle', 'object']},
  renderEmpty: uiBlockSlot('renderEmpty'),
  popupContainer: {name: 'popupContainer', type: 'any', types: ['select', 'string'], options: popupContainers},
  prefixCls: {name: 'prefixCls', type: 'string'},
  iconPrefixCls: {name: 'iconPrefixCls', type: 'string'},
  csp: {name: 'csp', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'theme',
    icon: 'antd:skin',
    tags: ['ui-addon'],
    configs: defaultConfigs,
    properties: [
      {name: 'algorithm', type: 'any', types: ['select', 'array'], options: themeAlgorithms},
      {name: 'colorPrimary', type: 'color'},
      {name: 'themeConfig', type: 'object'},
      {name: 'borderRadius', type: 'number', min: 0, step: 1},
      {name: 'componentSize', type: 'select', options: componentSizes},
      {name: 'componentDisabled', type: 'toggle'},
      {name: 'variant', type: 'select', options: componentVariants},
      {name: 'direction', type: 'select', options: directionTypes},
      {name: 'locale', type: 'any', types: ['select', 'object'], options: builtInLocaleNames},
    ],
    optional: themeOptional,
    optionalSuggestions: ['token', 'components', 'renderEmpty', 'wave', 'popupContainer', 'props'],
    init: {},
  },
  'ui',
  undefined,
  {meta: {[addonMetaKey]: ThemeAddon}}
);
