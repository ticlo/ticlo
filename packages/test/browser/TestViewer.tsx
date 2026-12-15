import React, {Component, useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode} from 'react';
import {ElementMap, TicloPage, type ComponentContextValue} from '@ticlo/react';
import type {Block} from '@ticlo/core';
import type {FlowTestCase} from '../FlowTestCase.ts';
import type {BrowserTestHost} from '../Interface.ts';

interface ErrorBoundaryProps {
  testCase: FlowTestCase;
  children: ReactNode;
}

interface ErrorBoundaryState {
  error?: Error;
}

class TestErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {error};
  }

  componentDidCatch(error: Error) {
    this.props.testCase.failExternal('ReactRenderError', error);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.testCase !== this.props.testCase && this.state.error) {
      this.setState({error: undefined});
    }
  }

  render() {
    if (this.state.error) {
      return <div style={{padding: 12, color: '#cf1322', fontSize: 12}}>Render error: {this.state.error.message}</div>;
    }
    return this.props.children;
  }
}

export interface TestViewerProps {
  testCase: FlowTestCase | null;
  runKey?: number;
  className?: string;
  style?: CSSProperties;
  fallback?: ReactNode;
}

const defaultFallback = (
  <div style={{padding: 16, color: '#888', fontSize: 12}}>This test flow has no #main UI component.</div>
);

const emptyFallback = <div style={{padding: 16, color: '#888', fontSize: 12}}>No active test selected.</div>;

export function TestViewer({testCase, runKey = 0, className, style, fallback}: TestViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const elementMap = useMemo(() => {
    void testCase?._blockId;
    void runKey;
    return new ElementMap();
  }, [testCase?._blockId, runKey]);

  const context = useMemo<ComponentContextValue<Block | string>>(
    () => ({
      designMode: false,
      elementMap,
      select: () => false,
      addSelection: () => false,
    }),
    [elementMap]
  );

  useLayoutEffect(() => {
    if (!testCase) return undefined;
    const host: BrowserTestHost = {
      get container() {
        return containerRef.current;
      },
      elementMap,
      reportError: (source, error) => testCase.failExternal(source, error),
    };
    testCase.browserHost = host;
    return () => {
      if (testCase.browserHost === host) {
        testCase.browserHost = undefined;
      }
    };
  }, [testCase, elementMap]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'auto',
        ...style,
      }}
    >
      {testCase ? (
        <TestErrorBoundary key={`${testCase._blockId}-${runKey}`} testCase={testCase}>
          <TicloPage
            block={testCase}
            key={`${testCase._blockId}-${runKey}`}
            context={context}
            fallback={fallback ?? defaultFallback}
          />
        </TestErrorBoundary>
      ) : (
        emptyFallback
      )}
    </div>
  );
}
