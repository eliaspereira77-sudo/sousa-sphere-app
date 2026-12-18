export type AuditCategory =
  | 'dna_shield'
  | 'duplications'
  | 'security'
  | 'encoding'
  | 'local_vs_backend';

export type AuditSeverity = 'critical' | 'warning' | 'optional';

export interface AuditedFile {
  id: string;
  name: string;
  size: number;
  content: string;
  extension: 'html' | 'css' | 'js' | 'json' | 'other';
  hasUtf8Bom: boolean;
  lineEnding: 'LF' | 'CRLF' | 'MIXED' | 'NONE';
  loadedAt: string;
  source: 'upload' | 'paste';
}

export interface RootAuditReport4Points {
  whereItBreaks: string;
  whyItBreaks: string;
  rootFix: string;
  founderAction: string;
}

export interface AuditFinding {
  id: string;
  fileId: string;
  fileName: string;
  category: AuditCategory;
  severity: AuditSeverity;
  preCommitAction: 'bloquear' | 'revisar' | 'opcional';
  ruleCode: string;
  title: string;
  description: string;
  line: number;
  relatedLines?: number[];
  symbol?: string;
  excerpt: string;
  suggestion: string;
  rootReport: RootAuditReport4Points;
}

export interface LocalBackendItem {
  id: string;
  fileId: string;
  fileName: string;
  line: number;
  kind: 'local_storage' | 'mock_data' | 'network_call' | 'external_cdn' | 'backend_sdk';
  label: string;
  excerpt: string;
  regra0800Risk: 'seguro_local' | 'atencao_offline' | 'pressupoe_backend';
  note: string;
}

export interface FileAuditSummary {
  fileId: string;
  fileName: string;
  extension: AuditedFile['extension'];
  totalLines: number;
  sizeBytes: number;
  hasCharsetMeta: boolean | null;
  hasPtBrLang: boolean | null;
  mojibakeCount: number;
  criticalCount: number;
  warningCount: number;
  optionalCount: number;
  detectedColors: {
    navy: boolean;
    gold: boolean;
    white: boolean;
  };
}

export interface ImageCompressionIssue {
  line: number;
  kind: 'upload_missing_webp' | 'upload_missing_limit' | 'non_webp_canvas' | 'legacy_image_ref' | 'oversized_data_uri';
  source: string;
  format?: string;
  estimatedBytes?: number;
  suggestion: string;
}

export interface ImageCompressionFileAudit {
  fileId: string;
  fileName: string;
  targetFormat: 'image/webp';
  maxSizeBytes: number;
  hasUploadFlow: boolean;
  hasAutoWebpCompression: boolean;
  has150KbLimit: boolean;
  compliant: boolean;
  issues: ImageCompressionIssue[];
  recommendation: string;
}

export interface ImageCompressionSummary {
  targetFormat: 'image/webp';
  maxSizeBytes: number;
  maxSizeKb: number;
  totalFilesAudited: number;
  compliantFiles: number;
  nonCompliantFiles: number;
  totalIssues: number;
  fileAudits: ImageCompressionFileAudit[];
  generalRecommendation: string;
}

export interface WolverineAutoFixItem {
  ruleCode: string;
  label: string;
  count: number;
  sampleBefore: string;
  sampleAfter: string;
}

export interface WolverineAutoFixResult {
  fileName: string;
  originalContent: string;
  correctedContent: string;
  changed: boolean;
  totalFixes: number;
  fixes: WolverineAutoFixItem[];
}

export interface ProjectAuditReport {
  generatedAt: string;
  files: FileAuditSummary[];
  findings: AuditFinding[];
  localBackendItems: LocalBackendItem[];
  imageCompression: ImageCompressionSummary;
  wolverineAutoFix?: {
    applied: boolean;
    totalFilesTouched: number;
    totalFixes: number;
    byFile: Array<{
      fileId: string;
      fileName: string;
      fixes: WolverineAutoFixItem[];
    }>;
  };
  counts: {
    total: number;
    critical: number;
    warning: number;
    optional: number;
    byCategory: Record<AuditCategory, number>;
  };
}

export type ActiveView =
  | 'preview'
  | 'overview'
  | 'dna_shield'
  | 'duplications'
  | 'security'
  | 'encoding'
  | 'local_vs_backend'
  | 'precommit'
  | 'source';
