import {
  Dispatch,
  SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { ArtifactMarkdownV3, ArtifactV3 } from "@opencanvas/shared/types";
import "@blocknote/core/fonts/inter.css";
import {
  getDefaultReactSlashMenuItems,
  SuggestionMenuController,
  useCreateBlockNote,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import { isArtifactMarkdownContent } from "@opencanvas/shared/utils/artifacts";
import { useGraphContext } from "@/contexts/GraphContext";
import React from "react";
import { Textarea } from "../ui/textarea";
import { cn } from "@/lib/utils";
import { TextCanvasToolbar } from "./TextCanvasToolbar";

const cleanText = (text: string) => {
  return text.replaceAll("\\\n", "\n");
};

const updateArtifactMarkdown = (
  setArtifact: Dispatch<SetStateAction<ArtifactV3 | undefined>>,
  fullMarkdown: string
) => {
  setArtifact((prev) => {
    if (!prev) {
      return {
        currentIndex: 1,
        contents: [
          {
            index: 1,
            fullMarkdown,
            title: "Untitled",
            type: "text",
          },
        ],
      };
    }

    return {
      ...prev,
      contents: prev.contents.map((content: ArtifactMarkdownV3) => {
        if (content.index === prev.currentIndex) {
          return {
            ...content,
            fullMarkdown,
          };
        }
        return content;
      }),
    };
  });
};

export interface TextRendererProps {
  isEditing: boolean;
  isInputVisible: boolean;
}

export function TextRendererComponent(props: TextRendererProps) {
  const editor = useCreateBlockNote({});
  const { graphData } = useGraphContext();
  const {
    artifact,
    isStreaming,
    updateRenderedArtifactRequired,
    firstTokenReceived,
    setArtifact,
    setSelectedBlocks,
    setUpdateRenderedArtifactRequired,
  } = graphData;

  const [rawMarkdown, setRawMarkdown] = useState("");
  const [isRawView, setIsRawView] = useState(false);
  const [manuallyUpdatingArtifact, setManuallyUpdatingArtifact] =
    useState(false);
  const [toolbarRefreshToken, setToolbarRefreshToken] = useState(0);
  const selectionRequestId = useRef(0);
  const isComposition = useRef(false);

  const currentContent = artifact?.contents.find(
    (content) => content.index === artifact.currentIndex && content.type === "text"
  ) as ArtifactMarkdownV3 | undefined;

  const syncSelectedBlocks = useCallback(async () => {
    const requestId = ++selectionRequestId.current;
    const selectedText = editor.getSelectedText();
    const selection = editor.getSelection();

    if (!selectedText || !selection || isRawView) {
      setSelectedBlocks(undefined);
      return;
    }

    if (!artifact || !currentContent || !isArtifactMarkdownContent(currentContent)) {
      setSelectedBlocks(undefined);
      return;
    }

    const [markdownBlock, fullMarkdown] = await Promise.all([
      editor.blocksToMarkdownLossy(selection.blocks),
      editor.blocksToMarkdownLossy(editor.document),
    ]);

    if (requestId !== selectionRequestId.current) {
      return;
    }

    setSelectedBlocks({
      fullMarkdown: cleanText(fullMarkdown),
      markdownBlock: cleanText(markdownBlock),
      selectedText: cleanText(selectedText),
    });
  }, [artifact, currentContent, editor, isRawView, setSelectedBlocks]);

  useEffect(() => {
    if (!props.isInputVisible) {
      setSelectedBlocks(undefined);
    }
  }, [props.isInputVisible, setSelectedBlocks]);

  useEffect(() => {
    if (isRawView) {
      setSelectedBlocks(undefined);
    }
  }, [isRawView, setSelectedBlocks]);

  useEffect(() => {
    if (!artifact || !currentContent) {
      return;
    }

    if (
      !isStreaming &&
      !manuallyUpdatingArtifact &&
      !updateRenderedArtifactRequired
    ) {
      return;
    }

    (async () => {
      try {
        setManuallyUpdatingArtifact(true);
        const markdownAsBlocks = await editor.tryParseMarkdownToBlocks(
          currentContent.fullMarkdown
        );
        editor.replaceBlocks(editor.document, markdownAsBlocks);
        if (isRawView) {
          setRawMarkdown(currentContent.fullMarkdown);
        }
      } finally {
        setManuallyUpdatingArtifact(false);
        setUpdateRenderedArtifactRequired(false);
        setToolbarRefreshToken((previous) => previous + 1);
      }
    })();
  }, [
    artifact,
    currentContent,
    editor,
    isRawView,
    isStreaming,
    manuallyUpdatingArtifact,
    setUpdateRenderedArtifactRequired,
    updateRenderedArtifactRequired,
  ]);

  useEffect(() => {
    if (isRawView) {
      editor.blocksToMarkdownLossy(editor.document).then(setRawMarkdown);
      return;
    }

    if (!rawMarkdown) {
      return;
    }

    (async () => {
      try {
        setManuallyUpdatingArtifact(true);
        const markdownAsBlocks = await editor.tryParseMarkdownToBlocks(
          rawMarkdown
        );
        editor.replaceBlocks(editor.document, markdownAsBlocks);
      } finally {
        setManuallyUpdatingArtifact(false);
        setToolbarRefreshToken((previous) => previous + 1);
      }
    })();
  }, [editor, isRawView, rawMarkdown]);

  const onChange = async () => {
    if (
      isStreaming ||
      manuallyUpdatingArtifact ||
      updateRenderedArtifactRequired ||
      isRawView
    ) {
      return;
    }

    const fullMarkdown = await editor.blocksToMarkdownLossy(editor.document);
    updateArtifactMarkdown(setArtifact, fullMarkdown);
    setToolbarRefreshToken((previous) => previous + 1);
  };

  const onChangeRawMarkdown = (
    event: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    const nextRawMarkdown = event.target.value;
    setRawMarkdown(nextRawMarkdown);
    updateArtifactMarkdown(setArtifact, nextRawMarkdown);
  };

  const handleSelectionChange = useCallback(() => {
    setToolbarRefreshToken((previous) => previous + 1);
    void syncSelectedBlocks();
  }, [syncSelectedBlocks]);

  if (!currentContent) {
    return <div className="h-full w-full" />;
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col border-t border-gray-200 bg-[#FCFCFA]">
      <TextCanvasToolbar
        currentArtifactContent={currentContent}
        editor={editor}
        isRawView={isRawView}
        refreshToken={toolbarRefreshToken}
        setIsRawView={setIsRawView}
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-5 py-6 lg:px-8">
          {isRawView ? (
            <Textarea
              className="h-[calc(100vh-260px)] min-h-[460px] whitespace-pre-wrap rounded-xl border border-gray-200 bg-white px-5 py-4 font-mono text-sm shadow-sm outline-none ring-0 focus-visible:ring-0 focus-visible:ring-offset-0"
              disabled={isStreaming}
              value={rawMarkdown}
              onChange={onChangeRawMarkdown}
            />
          ) : (
            <>
              <style jsx global>{`
                .pulse-text .bn-block-group {
                  animation: pulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite;
                }

                @keyframes pulse {
                  0%,
                  100% {
                    opacity: 1;
                  }
                  50% {
                    opacity: 0.3;
                  }
                }
              `}</style>
              <BlockNoteView
                theme="light"
                formattingToolbar={false}
                slashMenu={false}
                onChange={onChange}
                onSelectionChange={handleSelectionChange}
                onCompositionStartCapture={() => (isComposition.current = true)}
                onCompositionEndCapture={() => (isComposition.current = false)}
                editable={!isStreaming && !manuallyUpdatingArtifact}
                editor={editor}
                className={cn(
                  isStreaming && !firstTokenReceived ? "pulse-text" : "",
                  "custom-blocknote-theme text-canvas-editor rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-sm"
                )}
              >
                <SuggestionMenuController
                  getItems={async () =>
                    getDefaultReactSlashMenuItems(editor).filter(
                      (item) => item.group !== "Media"
                    )
                  }
                  triggerCharacter={"/"}
                />
              </BlockNoteView>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export const TextRenderer = React.memo(TextRendererComponent);
