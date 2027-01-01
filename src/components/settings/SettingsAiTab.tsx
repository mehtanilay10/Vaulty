"use client";

import {
  Activity,
  AlertCircle,
  AlertOctagon,
  CheckCircle2,
  Clock,
  FileText,
  RefreshCw,
  Sparkles,
} from "lucide-react";

import {
  MetricTile,
  SettingsSection,
  type SettingsUserStats,
} from "@/components/settings/SettingsPrimitives";
import { Button } from "@/components/ui/Button";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { K, useTranslation } from "@/i18n";

export function SettingsAiTab({
  stats,
  processingAi,
  cleaningAi,
  recentAiCount,
  onBatchAi,
  onQueueAllAi,
  onShowAiActivity,
}: {
  stats: SettingsUserStats | null;
  processingAi: boolean;
  cleaningAi: boolean;
  recentAiCount: number;
  onBatchAi: (mode: "ALL" | "FAILED" | "PENDING") => void;
  onQueueAllAi: () => void;
  onShowAiActivity: () => void;
}) {
  const { t, formatDateTime } = useTranslation();

  return (
    <>
      {stats && (
        <SettingsSection
          id="ai-summary"
          icon={<Sparkles className="h-4 w-4" strokeWidth={1.5} />}
          title={t(K.settings.ai.summaryTitle)}
          description={t(K.settings.ai.summaryDesc)}
        >
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <MetricTile
              label={t(K.settings.ai.totalDocs)}
              value={stats.totalDocuments}
              tone="brand"
              icon={<FileText className="h-3.5 w-3.5" />}
            />
            <MetricTile
              label={t(K.settings.ai.aiReady)}
              value={stats.aiProcessed}
              tone="success"
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
            />
            <MetricTile
              label={t(K.settings.ai.queued)}
              value={stats.aiQueued}
              tone="info"
              icon={<Clock className="h-3.5 w-3.5" />}
            />
            <MetricTile
              label={t(K.settings.ai.processing)}
              value={stats.aiProcessing}
              tone="warning"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            />
            <MetricTile
              label={t(K.settings.ai.failed)}
              value={stats.aiFailed}
              tone="danger"
              icon={<AlertOctagon className="h-3.5 w-3.5" />}
            />
            <MetricTile
              label={t(K.settings.ai.notRequested)}
              value={stats.aiUnprocessed}
              tone="neutral"
              icon={<AlertCircle className="h-3.5 w-3.5" />}
            />
          </div>

          {(stats.aiFailed > 0 || stats.aiQueued > 0 || stats.aiProcessing > 0) && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button onClick={() => onBatchAi("ALL")} disabled={processingAi}>
                {processingAi ? (
                  <LoadingSpinner className="w-4 h-4" />
                ) : (
                  <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                )}
                {t(K.settings.ai.processAll)}
              </Button>
              {stats.aiFailed > 0 && (
                <Button
                  variant="secondary"
                  onClick={() => onBatchAi("FAILED")}
                  disabled={processingAi}
                >
                  {processingAi ? (
                    <LoadingSpinner className="w-4 h-4" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  {t(K.settings.ai.retryFailed, { n: stats.aiFailed })}
                </Button>
              )}
              {(stats.aiQueued > 0 || stats.aiProcessing > 0) && (
                <Button
                  variant="secondary"
                  onClick={() => onBatchAi("PENDING")}
                  disabled={processingAi}
                >
                  {processingAi ? (
                    <LoadingSpinner className="w-4 h-4" />
                  ) : (
                    <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                  )}
                  {t(K.settings.ai.processPending, {
                    n: stats.aiQueued + stats.aiProcessing,
                  })}
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={onQueueAllAi}
                disabled={processingAi || cleaningAi}
              >
                {processingAi ? (
                  <LoadingSpinner className="w-4 h-4" />
                ) : (
                  <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                )}
                {t(K.settings.ai.queueUnprocessed)}
              </Button>
              <Button variant="secondary" onClick={onShowAiActivity} disabled={recentAiCount === 0}>
                <Clock className="w-4 h-4" />
                {t(K.settings.ai.viewHistory)}
              </Button>
            </div>
          )}
        </SettingsSection>
      )}

      {stats?.worker && (
        <SettingsSection
          id="queue-health"
          icon={<Activity className="h-4 w-4" />}
          title={t(K.settings.ai.queueTitle)}
          description={t(K.settings.ai.queueDesc)}
        >
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <MetricTile
              label={t(K.settings.ai.queuedJobs)}
              value={stats.worker.queued}
              tone="info"
            />
            <MetricTile
              label={t(K.settings.ai.processing)}
              value={stats.worker.processing}
              tone="warning"
            />
            <MetricTile label={t(K.settings.ai.failed)} value={stats.worker.failed} tone="danger" />
            <MetricTile
              label={t(K.settings.ai.retrying)}
              value={stats.worker.retrying}
              tone="warning"
            />
            <MetricTile
              label={t(K.settings.ai.avgDuration)}
              value={`${stats.worker.avgProcessingTimeSeconds}s`}
            />
            <MetricTile
              label={t(K.settings.ai.successRate)}
              value={`${(stats.worker.successRate * 100).toFixed(1)}%`}
              tone="success"
            />
          </div>
          {stats.worker.oldestQueuedAt && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-text-muted">
              <Clock className="h-3.5 w-3.5" />
              {t(K.settings.ai.oldestQueued, {
                date: formatDateTime(stats.worker.oldestQueuedAt),
              })}
            </p>
          )}
        </SettingsSection>
      )}
    </>
  );
}
