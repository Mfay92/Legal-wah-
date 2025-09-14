import React from 'react';
import { FileText, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';

interface Document {
  id: string;
  originalName: string;
  extractedText?: string;
  sections?: Array<{
    id: string;
    title: string;
    content: string;
    enabled: boolean;
  }>;
  flaggedAreas?: Array<{
    section: string;
    issue: string;
    text: string;
    needsReview: boolean;
  }>;
}

interface DocumentViewerProps {
  document: Document;
}

export function DocumentViewer({ document }: DocumentViewerProps) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Extracted Text
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="bg-gray-50 p-4 rounded-lg max-h-96 overflow-y-auto">
            <pre className="whitespace-pre-wrap text-sm font-mono">
              {document.extractedText || 'No text extracted yet.'}
            </pre>
          </div>
        </CardContent>
      </Card>

      {document.sections && document.sections.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Document Structure</CardTitle>
            <p className="text-sm text-gray-600">
              {document.sections.length} sections identified
            </p>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {document.sections.map((section) => (
                <div key={section.id} className="border rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Badge variant="outline">{section.title}</Badge>
                    <span className="text-xs text-gray-500">
                      {section.content.length} characters
                    </span>
                  </div>
                  <p className="text-sm text-gray-700 line-clamp-3">
                    {section.content}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {document.flaggedAreas && document.flaggedAreas.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-500" />
              Flagged Areas ({document.flaggedAreas.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {document.flaggedAreas.map((area, index) => (
                <div key={index} className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant="outline">{area.section}</Badge>
                  </div>
                  <p className="text-sm font-medium text-amber-800 mb-1">{area.issue}</p>
                  <p className="text-xs text-gray-600">"{area.text}"</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}