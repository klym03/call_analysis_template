"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { Edit3, Save, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@repo/shared";
import type { TranscriptSegment } from "@repo/shared";

interface TranscriptViewerProps {
  transcript: TranscriptSegment[];
  isEditing: boolean;
  onToggleEdit: () => void;
  onSave: (transcript: TranscriptSegment[]) => void;
  isSaving: boolean;
  currentTime?: number;
  onSegmentClick?: (time: number) => void;
}

const speakerLabels: Record<string, string> = {
  agent: "Менеджер",
  customer: "Гість",
};

function getWordTimings(text: string, startTime: number, endTime: number) {
  const words = text.split(/(\s+)/);
  const totalChars = text.length;
  const duration = endTime - startTime;
  let charOffset = 0;

  return words.map((word) => {
    const wordStart = startTime + (charOffset / totalChars) * duration;
    charOffset += word.length;
    const wordEnd = startTime + (charOffset / totalChars) * duration;
    return { word, start: wordStart, end: wordEnd, isSpace: /^\s+$/.test(word) };
  });
}

export function TranscriptViewer({
  transcript,
  isEditing,
  onToggleEdit,
  onSave,
  isSaving,
  currentTime,
  onSegmentClick,
}: TranscriptViewerProps) {
  const [editableTranscript, setEditableTranscript] = useState<
    TranscriptSegment[]
  >([]);
  const activeRef = useRef<HTMLDivElement>(null);

  const activeSegmentIndex = useMemo(() => {
    if (currentTime === undefined || isEditing) return -1;
    return transcript.findIndex(
      (seg) => seg.start_time <= currentTime && currentTime < seg.end_time
    );
  }, [currentTime, transcript, isEditing]);

  useEffect(() => {
    if (activeSegmentIndex < 0 || !activeRef.current) return;
    activeRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeSegmentIndex]);

  const handleStartEdit = useCallback(() => {
    setEditableTranscript(transcript.map((seg) => ({ ...seg })));
    onToggleEdit();
  }, [transcript, onToggleEdit]);

  const handleCancel = useCallback(() => {
    setEditableTranscript([]);
    onToggleEdit();
  }, [onToggleEdit]);

  const handleSwapSpeaker = useCallback(
    (index: number, newSpeaker: "agent" | "customer") => {
      setEditableTranscript((prev) =>
        prev.map((seg, i) =>
          i === index ? { ...seg, speaker: newSpeaker } : seg
        )
      );
    },
    []
  );

  const handleSave = useCallback(() => {
    onSave(editableTranscript);
  }, [editableTranscript, onSave]);

  const segments = isEditing ? editableTranscript : transcript;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Транскрипцiя</h3>
        <div className="flex items-center gap-2">
          {isEditing ? (
            <>
              <Button
                variant="default"
                size="sm"
                onClick={handleSave}
                disabled={isSaving}
              >
                <Save className="h-3.5 w-3.5" />
                {isSaving ? "Збереження..." : "Зберегти та перерахувати"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCancel}
                disabled={isSaving}
              >
                <X className="h-3.5 w-3.5" />
                Скасувати
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={handleStartEdit}>
              <Edit3 className="h-3.5 w-3.5" />
              Змiнити ролi
            </Button>
          )}
        </div>
      </div>

      {segments.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Транскрипцiя вiдсутня
        </p>
      ) : (
        <div className="divide-y divide-gray-100">
          {segments.map((segment, index) => {
            const isActive = index === activeSegmentIndex;
            const isPast =
              currentTime !== undefined &&
              !isEditing &&
              segment.end_time <= currentTime;
            const isAgent = segment.speaker === "agent";

            return (
              <div
                key={index}
                ref={isActive ? activeRef : undefined}
                className={cn(
                  "flex gap-3 px-1 py-3 transition-colors duration-150",
                  isActive && "bg-blue-50/60",
                  !isActive && !isEditing && onSegmentClick && "cursor-pointer hover:bg-gray-50"
                )}
                onClick={
                  !isEditing && onSegmentClick
                    ? () => onSegmentClick(segment.start_time)
                    : undefined
                }
              >
                <div className="flex w-20 shrink-0 flex-col pt-0.5">
                  <span
                    className={cn(
                      "text-xs font-medium",
                      isAgent ? "text-blue-700" : "text-gray-600"
                    )}
                  >
                    {speakerLabels[segment.speaker] ?? segment.speaker}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {formatDuration(Math.floor(segment.start_time))}
                  </span>
                </div>

                <div className="flex-1 text-sm leading-relaxed">
                  {isActive && currentTime !== undefined ? (
                    <HighlightedText
                      text={segment.text}
                      startTime={segment.start_time}
                      endTime={segment.end_time}
                      currentTime={currentTime}
                    />
                  ) : (
                    <span
                      className={cn(
                        isPast ? "text-muted-foreground" : "text-foreground"
                      )}
                    >
                      {segment.text}
                    </span>
                  )}
                </div>

                {isEditing && (
                  <div className="flex shrink-0 gap-1">
                    <Button
                      variant={isAgent ? "default" : "outline"}
                      size="sm"
                      className="h-6 px-2 text-[10px]"
                      onClick={() => handleSwapSpeaker(index, "agent")}
                    >
                      Менеджер
                    </Button>
                    <Button
                      variant={!isAgent ? "default" : "outline"}
                      size="sm"
                      className="h-6 px-2 text-[10px]"
                      onClick={() => handleSwapSpeaker(index, "customer")}
                    >
                      Гість
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function HighlightedText({
  text,
  startTime,
  endTime,
  currentTime,
}: {
  text: string;
  startTime: number;
  endTime: number;
  currentTime: number;
}) {
  const words = useMemo(
    () => getWordTimings(text, startTime, endTime),
    [text, startTime, endTime]
  );

  return (
    <>
      {words.map((w, i) => {
        if (w.isSpace) return <span key={i}>{w.word}</span>;
        const spoken = currentTime >= w.end;
        const speaking = currentTime >= w.start && currentTime < w.end;
        return (
          <span
            key={i}
            className={cn(
              "transition-colors duration-100",
              spoken && "text-foreground",
              speaking && "text-blue-600 font-medium",
              !spoken && !speaking && "text-gray-400"
            )}
          >
            {w.word}
          </span>
        );
      })}
    </>
  );
}
