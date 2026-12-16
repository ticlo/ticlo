import React from 'react';
import {
  CheckCircleFilled,
  ClockCircleFilled,
  CloseCircleFilled,
  ExclamationCircleFilled,
  HourglassFilled,
  WarningFilled,
} from '@ant-design/icons';
import {Popover} from 'antd';
import {ErrorEvent, WarningEvent, encodeDisplay, stopPropagation} from '@ticlo/core';
import type {BlockTestStatus, ClientConn} from '@ticlo/core/editor.ts';
import {useConnectionValue} from '../component/useConnectionValue.ts';
import {t} from '../component/LocalizedLabel.tsx';

function selectStatus(value: unknown): ErrorEvent | WarningEvent | undefined {
  return value instanceof ErrorEvent || value instanceof WarningEvent ? value : undefined;
}

export const BlockStatus = React.memo(function BlockStatus({
  conn,
  path,
  testStatus,
}: {
  conn: ClientConn;
  path: string;
  testStatus?: BlockTestStatus | null;
}) {
  const status = useConnectionValue(conn, `${path}.#emit`, selectStatus);
  const waiting = useConnectionValue(conn, `${path}.#wait`, Boolean);
  if (!status && !waiting && !testStatus) return null;

  const error = status instanceof ErrorEvent;
  let title: React.ReactNode = status?.type;
  if (error && title === ErrorEvent.defaultType) title = t('Error');
  if (!error && title === WarningEvent.OutOfSync) title = 'Out of sync';
  const detail = error ? status.detail : undefined;
  const message = error ? (status.detailMessage ?? (detail == null ? '' : encodeDisplay(detail))) : '';
  const origin = error && status.originPath !== path ? status.originPath : undefined;
  return (
    <span
      className="ticl-e-block-status"
      onMouseDown={stopPropagation}
      onDoubleClick={stopPropagation}
      onClick={stopPropagation}
    >
      {status ? (
        <Popover
          title={title}
          content={
            message || origin ? (
              <>
                {origin && <div>{origin}</div>}
                {message && <div className="ticl-e-block-error-message">{message}</div>}
              </>
            ) : undefined
          }
          trigger="click"
          placement="bottomLeft"
        >
          {error ? (
            <ExclamationCircleFilled className="ticl-e-block-error" />
          ) : (
            <WarningFilled className="ticl-e-block-warning" />
          )}
        </Popover>
      ) : null}
      {waiting ? <HourglassFilled className="ticl-e-block-wait" /> : null}
      {testStatus ? (
        <span className={`ticl-e-block-test ticl-e-test-${testStatus.state}`}>
          {testStatus.state === 'passed' ? (
            <CheckCircleFilled />
          ) : testStatus.state === 'failed' ? (
            <CloseCircleFilled />
          ) : (
            <ClockCircleFilled />
          )}
          {testStatus.total != null ? (
            <span className="ticl-e-test-count">
              {testStatus.passed ?? 0}/{testStatus.total}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
});
