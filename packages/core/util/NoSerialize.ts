export interface BlockRef {
  getFullPath(): string;
}

// When object can't be serialized but we still want it to show it's name in the editor
export class NoSerialize {
  type: string;
  value: string;
  constructor(public title: string) {
    const colonIndex = title.indexOf(':');
    if (colonIndex > 0) {
      this.type = title.substring(0, colonIndex);
      this.value = title.substring(colonIndex + 1);
    }
  }

  toString() {
    return `${this.title}`;
  }
  toJSON() {
    return `\b:${this.title}`;
  }
}

export class SerializedBlock extends NoSerialize implements BlockRef {
  constructor(public readonly fullPath: string) {
    super(`Block:${fullPath}`);
  }

  getFullPath(): string {
    return this.fullPath;
  }
}

export function getBlockRefPath(value: unknown): string | undefined {
  if (value != null && typeof value === 'object' && typeof (value as BlockRef).getFullPath === 'function') {
    return (value as BlockRef).getFullPath();
  }
  return undefined;
}

export function decodeUnknown(str: string): any {
  const title = str.substring(2);
  if (title.startsWith('Block:')) {
    return new SerializedBlock(title.substring(6));
  }
  return new NoSerialize(title);
}

export function encodeUnknown(obj: object): any {
  return `\b:${obj.toString()}`;
}

export function escapedObject<T>(title: string, obj: T): T & NoSerialize {
  (obj as any).__proto__ = NoSerialize.prototype;
  (obj as any).title = title;
  return obj as any;
}
