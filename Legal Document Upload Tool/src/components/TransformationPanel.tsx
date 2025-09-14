import React, { useState } from 'react';
import { Wand2, FileText, Users, Combine } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Checkbox } from './ui/checkbox';
import { toast } from 'sonner@2.0.3';

interface Document {
  id: string;
  originalName: string;
  sections?: Array<{
    id: string;
    title: string;
    content: string;
    enabled: boolean;
  }>;
}

interface TransformationPanelProps {
  document: Document;
  serverUrl: string;
  authToken: string;
}

export function TransformationPanel({ document, serverUrl, authToken }: TransformationPanelProps) {
  const [transforming, setTransforming] = useState(false);
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [transformationResults, setTransformationResults] = useState<{
    [key: string]: string;
  }>({});

  const enabledSections = document.sections?.filter(s => s.enabled) || [];

  const handleSectionSelect = (sectionId: string, checked: boolean) => {
    if (checked) {
      setSelectedSections(prev => [...prev, sectionId]);
    } else {
      setSelectedSections(prev => prev.filter(id => id !== sectionId));
    }
  };

  const selectAllSections = () => {
    setSelectedSections(enabledSections.map(s => s.id));
  };

  const clearSelection = () => {
    setSelectedSections([]);
  };

  const transformDocument = async (type: 'concise' | 'plain' | 'both') => {
    if (selectedSections.length === 0) {
      toast.error('Please select at least one section to transform');
      return;
    }

    setTransforming(true);
    try {
      const response = await fetch(`${serverUrl}/transform/${document.id}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type,
          sections: selectedSections,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Transformation failed');
      }

      setTransformationResults(prev => ({
        ...prev,
        [type]: result.transformedText
      }));

      toast.success(`Document transformed to ${type} format!`);

    } catch (error) {
      console.error('Transformation error:', error);
      toast.error(`Transformation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setTransforming(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Document Transformation</CardTitle>
          <p className="text-sm text-gray-600">
            Transform your document into different formats using AI
          </p>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-medium">Select Sections to Transform</h3>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={selectAllSections}>
                    Select All
                  </Button>
                  <Button variant="outline" size="sm" onClick={clearSelection}>
                    Clear
                  </Button>
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {enabledSections.map((section) => (
                  <div key={section.id} className="flex items-center space-x-2 p-3 border rounded-lg">
                    <Checkbox
                      id={section.id}
                      checked={selectedSections.includes(section.id)}
                      onCheckedChange={(checked) => handleSectionSelect(section.id, checked as boolean)}
                    />
                    <label htmlFor={section.id} className="text-sm font-medium cursor-pointer flex-1">
                      {section.title}
                    </label>
                  </div>
                ))}
              </div>
              
              {selectedSections.length > 0 && (
                <p className="text-sm text-blue-600 mt-2">
                  {selectedSections.length} section{selectedSections.length !== 1 ? 's' : ''} selected
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Button
                onClick={() => transformDocument('concise')}
                disabled={transforming || selectedSections.length === 0}
                className="h-20 flex flex-col items-center gap-2"
              >
                <FileText className="w-5 h-5" />
                <span>Make Concise</span>
              </Button>
              
              <Button
                onClick={() => transformDocument('plain')}
                disabled={transforming || selectedSections.length === 0}
                className="h-20 flex flex-col items-center gap-2"
              >
                <Users className="w-5 h-5" />
                <span>Plain Language</span>
              </Button>
              
              <Button
                onClick={() => transformDocument('both')}
                disabled={transforming || selectedSections.length === 0}
                className="h-20 flex flex-col items-center gap-2"
              >
                <Combine className="w-5 h-5" />
                <span>Concise + Plain</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {Object.keys(transformationResults).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wand2 className="w-5 h-5" />
              Transformation Results
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue={Object.keys(transformationResults)[0]} className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                {transformationResults.concise && (
                  <TabsTrigger value="concise">Concise</TabsTrigger>
                )}
                {transformationResults.plain && (
                  <TabsTrigger value="plain">Plain Language</TabsTrigger>
                )}
                {transformationResults.both && (
                  <TabsTrigger value="both">Combined</TabsTrigger>
                )}
              </TabsList>
              
              {Object.entries(transformationResults).map(([type, content]) => (
                <TabsContent key={type} value={type} className="mt-4">
                  <div className="bg-gray-50 p-4 rounded-lg max-h-96 overflow-y-auto">
                    <pre className="whitespace-pre-wrap text-sm">
                      {content}
                    </pre>
                  </div>
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
        </Card>
      )}
    </div>
  );
}