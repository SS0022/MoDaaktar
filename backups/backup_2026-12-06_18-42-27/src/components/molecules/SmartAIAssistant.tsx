import { useState } from 'react';
import { Sparkles, X, Check, RefreshCw } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { useOrg } from '@/src/contexts/OrgContext';
import { Tooltip } from '@/src/components/atoms/Tooltip';

interface SmartAIAssistantProps {
  onApply: (text: string) => void;
  currentText: string;
  contextPrompt?: string;
}

export function SmartAIAssistant({ onApply, currentText, contextPrompt = "Rewrite this professionally." }: SmartAIAssistantProps) {
  const { settings } = useOrg();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [generatedText, setGeneratedText] = useState("");
  const [customPrompt, setCustomPrompt] = useState(contextPrompt);
  const [aiError, setAiError] = useState("");

  if (!settings?.enable_smart_ai) return null;

  const handleGenerate = async () => {
    setLoading(true);
    setAiError("");
    setGeneratedText("");
    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `${customPrompt}\n\nCurrent text: ${currentText || '(empty)'}`
        })
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.status === 'success' && json.text) {
        setGeneratedText(json.text);
      } else {
        setAiError(json?.message || 'AI is not configured right now. Please write your text manually.');
      }
    } catch {
      setAiError('AI is not configured right now. Please write your text manually.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative inline-block">
      <Tooltip content="Smart AI Assistant" side="top">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Smart AI Assistant"
          className="w-10 h-10 flex items-center justify-center rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-500 hover:bg-indigo-100 hover:scale-105 active:scale-95 transition-all shadow-sm"
        >
          <Sparkles className="w-5 h-5" />
        </button>
      </Tooltip>

      {isOpen && (
        <div className="absolute right-0 top-12 w-[320px] bg-white rounded-3xl shadow-2xl border border-slate-200 z-50 overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-2 text-indigo-600">
              <Sparkles className="w-4 h-4" />
              <span className="text-xs font-black uppercase tracking-widest">AI AI Writer</span>
            </div>
            <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Instruction</label>
              <textarea
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                className="w-full text-sm bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-indigo-100 resize-none h-16"
                placeholder="What should the AI do?"
              />
            </div>

            {aiError && (
              <p role="alert" className="text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
                {aiError}
              </p>
            )}

            {generatedText && (
              <div className="space-y-2 border-t border-slate-100 pt-4 animate-in fade-in">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Result</label>
                <div className="bg-indigo-50/50 p-4 rounded-2xl text-sm text-slate-700 min-h-[80px]">
                  {generatedText}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={loading}
                className="flex-1 h-10 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {loading ? "Generating..." : (generatedText ? "Regenerate" : "Generate")}
              </button>

              {generatedText && !loading && (
                <button
                  type="button"
                  onClick={() => {
                    onApply(generatedText);
                    setIsOpen(false);
                  }}
                  className="w-10 h-10 flex items-center justify-center bg-success hover:opacity-90 text-white rounded-xl transition-colors"
                  title="Apply Selection"
                >
                  <Check className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
