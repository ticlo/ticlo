export * from './block/BlockStage.tsx';
export * from './property/PropertyList.tsx';
export * from './component/EditPolicyContext.tsx';
export * from './node-tree/NodeTree.tsx';
export * from './file-manager/FileManager.tsx';
export * from './icon/FileIcons.tsx';
export {registerAntdIcons, type AntdIconComponent} from './icon/AntdIcons.ts';
export {cacheCall} from './util/CachedCallback.ts';

import * as ticloI18n from '@ticlo/core/editor.ts';

// register special view

import './block/view/NoteView.tsx';
import './block/view/SliderWidget.tsx';
import './block/view/NoteWidget.tsx';
import './block/view/ButtonWidget.tsx';
import './block/view/WebAuthorizationWidget.tsx';

export async function initEditor() {
  const lng = window.localStorage.getItem('ticlo-lng');
  await ticloI18n.init(lng === 'zh' ? 'zh' : 'en');
}
