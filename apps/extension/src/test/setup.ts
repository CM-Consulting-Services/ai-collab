import { vi } from 'vitest';

// Mock VS Code API for unit tests
vi.mock('vscode', () => {
  // TreeItemCollapsibleState enum
  const TreeItemCollapsibleState = {
    None: 0,
    Collapsed: 1,
    Expanded: 2
  };

  // ThemeIcon class
  class ThemeIcon {
    constructor(public id: string, public color?: any) {}
  }

  // ThemeColor class
  class ThemeColor {
    constructor(public id: string) {}
  }

  // TreeItem class
  class TreeItem {
    label?: string;
    id?: string;
    iconPath?: any;
    description?: string;
    tooltip?: string;
    contextValue?: string;
    collapsibleState?: number;

    constructor(label: string, collapsibleState?: number) {
      this.label = label;
      this.collapsibleState = collapsibleState;
    }
  }

  // EventEmitter class
  class EventEmitter<T> {
    private listeners: Array<(e: T) => any> = [];

    get event() {
      return (listener: (e: T) => any) => {
        this.listeners.push(listener);
        return {
          dispose: () => {
            const index = this.listeners.indexOf(listener);
            if (index >= 0) {
              this.listeners.splice(index, 1);
            }
          }
        };
      };
    }

    fire(data: T): void {
      this.listeners.forEach(listener => listener(data));
    }
  }

  // Uri class
  class Uri {
    constructor(public scheme: string, public authority: string, public path: string) {}

    static file(path: string) {
      return new Uri('file', '', path);
    }

    static parse(uri: string) {
      return new Uri('vscode-webview', '', uri);
    }

    static joinPath(base: Uri, ...paths: string[]) {
      return new Uri(base.scheme, base.authority, `${base.path}/${paths.join('/')}`);
    }
  }

  // ViewColumn enum
  const ViewColumn = {
    One: 1,
    Two: 2,
    Three: 3
  };

  return {
    TreeItem,
    TreeItemCollapsibleState,
    ThemeIcon,
    ThemeColor,
    EventEmitter,
    Uri,
    ViewColumn,
    window: {
      createTreeView: vi.fn(),
      createWebviewPanel: vi.fn(),
      showInformationMessage: vi.fn(),
      showErrorMessage: vi.fn(),
      showWarningMessage: vi.fn(),
      showOpenDialog: vi.fn(),
      showQuickPick: vi.fn(),
      activeTextEditor: undefined,
      createOutputChannel: vi.fn(() => ({
        appendLine: vi.fn(),
        show: vi.fn(),
        hide: vi.fn(),
        dispose: vi.fn()
      }))
    },
    commands: {
      registerCommand: vi.fn((command, callback) => ({
        dispose: vi.fn()
      })),
      executeCommand: vi.fn()
    },
    workspace: {
      getConfiguration: vi.fn(() => ({
        get: vi.fn()
      })),
      onDidChangeConfiguration: vi.fn(),
      workspaceFolders: undefined,
      openTextDocument: vi.fn(),
      findFiles: vi.fn().mockResolvedValue([]),
      textDocuments: [],
      fs: {
        readFile: vi.fn(),
        writeFile: vi.fn(),
        stat: vi.fn(),
        createDirectory: vi.fn(),
        copy: vi.fn()
      }
    }
  };
});
