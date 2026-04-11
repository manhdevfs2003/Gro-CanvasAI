import { Dispatch, SetStateAction, useEffect, useMemo, useState } from "react";
import {
  BlockNoteEditor,
  BlockSchema,
  InlineContentSchema,
  StyleSchema,
} from "@blocknote/core";
import { ArtifactMarkdownV3 } from "@opencanvas/shared/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TooltipIconButton } from "../ui/assistant-ui/tooltip-icon-button";
import {
  Bold,
  CheckSquare,
  ChevronDown,
  Eye,
  EyeOff,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Sparkles,
  Strikethrough,
  Text,
  Underline,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CopyText } from "./components/CopyText";
import { ActionsToolbar } from "./actions_toolbar";
import { CustomQuickActions } from "./actions_toolbar/custom";
import { useGraphContext } from "@/contexts/GraphContext";
import { useAssistantContext } from "@/contexts/AssistantContext";
import { useUserContext } from "@/contexts/UserContext";

type TextCanvasEditor = BlockNoteEditor<
  BlockSchema,
  InlineContentSchema,
  StyleSchema
>;

type BlockFormatValue =
  | "paragraph"
  | "heading-1"
  | "heading-2"
  | "heading-3"
  | "bullet-list"
  | "numbered-list"
  | "check-list";

type StyleState = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
};

type ToolbarSnapshot = {
  blockFormat: BlockFormatValue;
  styles: StyleState;
  selectedText: string;
  blocks: any[];
};

const BLOCK_FORMAT_OPTIONS: Array<{
  value: BlockFormatValue;
  label: string;
  icon: typeof Text;
  type: string;
  props?: Record<string, boolean | number | string>;
}> = [
  {
    value: "paragraph",
    label: "Paragraph",
    icon: Text,
    type: "paragraph",
  },
  {
    value: "heading-1",
    label: "Heading 1",
    icon: Heading1,
    type: "heading",
    props: { level: 1 },
  },
  {
    value: "heading-2",
    label: "Heading 2",
    icon: Heading2,
    type: "heading",
    props: { level: 2 },
  },
  {
    value: "heading-3",
    label: "Heading 3",
    icon: Heading3,
    type: "heading",
    props: { level: 3 },
  },
  {
    value: "bullet-list",
    label: "Bullet list",
    icon: List,
    type: "bulletListItem",
  },
  {
    value: "numbered-list",
    label: "Numbered list",
    icon: ListOrdered,
    type: "numberedListItem",
  },
  {
    value: "check-list",
    label: "Checklist",
    icon: CheckSquare,
    type: "checkListItem",
  },
];

const getBlockFormat = (block: Record<string, any> | undefined): BlockFormatValue => {
  if (!block) {
    return "paragraph";
  }

  if (block.type === "heading") {
    const level = Number(block.props?.level ?? 1);
    if (level === 1) return "heading-1";
    if (level === 2) return "heading-2";
    return "heading-3";
  }

  if (block.type === "bulletListItem") return "bullet-list";
  if (block.type === "numberedListItem") return "numbered-list";
  if (block.type === "checkListItem") return "check-list";

  return "paragraph";
};

const getToolbarSnapshot = (editor: TextCanvasEditor): ToolbarSnapshot => {
  const selection = editor.getSelection();
  const currentBlock = editor.getTextCursorPosition().block;
  const styles = editor.getActiveStyles();

  return {
    blockFormat: getBlockFormat(currentBlock as Record<string, any>),
    styles: {
      bold: "bold" in styles,
      italic: "italic" in styles,
      underline: "underline" in styles,
      strike: "strike" in styles,
    },
    selectedText: editor.getSelectedText() ?? "",
    blocks:
      selection?.blocks?.length && selection.blocks.length > 0
        ? [...selection.blocks]
        : [currentBlock],
  };
};

function ToolbarDivider() {
  return <div className="h-6 w-px bg-gray-200" aria-hidden="true" />;
}

function FormattingButton({
  label,
  icon: Icon,
  selected = false,
  disabled = false,
  onClick,
}: {
  label: string;
  icon: typeof Bold;
  selected?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={label}
      disabled={disabled}
      className={cn(
        "h-8 min-w-8 px-2.5 text-gray-600",
        selected
          ? "bg-gray-900 text-white hover:bg-gray-900 hover:text-white"
          : "hover:bg-gray-100 hover:text-gray-900"
      )}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      <Icon className="h-4 w-4" />
    </Button>
  );
}

function ViewRawText({
  isRawView,
  setIsRawView,
}: {
  isRawView: boolean;
  setIsRawView: Dispatch<SetStateAction<boolean>>;
}) {
  return (
    <TooltipIconButton
      tooltip={`View ${isRawView ? "rendered" : "raw"} markdown`}
      variant="outline"
      delayDuration={300}
      onClick={() => setIsRawView((previous) => !previous)}
      className="h-8 w-8 rounded-md border-gray-200"
    >
      {isRawView ? (
        <EyeOff className="h-4 w-4 text-gray-600" />
      ) : (
        <Eye className="h-4 w-4 text-gray-600" />
      )}
    </TooltipIconButton>
  );
}

export interface TextCanvasToolbarProps {
  editor: TextCanvasEditor;
  isRawView: boolean;
  setIsRawView: Dispatch<SetStateAction<boolean>>;
  currentArtifactContent: ArtifactMarkdownV3;
  refreshToken: number;
}

export function TextCanvasToolbar(props: TextCanvasToolbarProps) {
  const { graphData } = useGraphContext();
  const { selectedAssistant } = useAssistantContext();
  const { user } = useUserContext();
  const [snapshot, setSnapshot] = useState<ToolbarSnapshot>(() =>
    getToolbarSnapshot(props.editor)
  );

  useEffect(() => {
    setSnapshot(getToolbarSnapshot(props.editor));
  }, [props.editor, props.refreshToken]);

  const selectedBlockOption = useMemo(
    () =>
      BLOCK_FORMAT_OPTIONS.find(
        (option) => option.value === snapshot.blockFormat
      ) ?? BLOCK_FORMAT_OPTIONS[0],
    [snapshot.blockFormat]
  );

  const applyBlockFormat = (value: BlockFormatValue) => {
    const option = BLOCK_FORMAT_OPTIONS.find((entry) => entry.value === value);
    if (!option) {
      return;
    }

    props.editor.focus();
    for (const block of snapshot.blocks) {
      props.editor.updateBlock(block, {
        type: option.type as any,
        props: option.props as any,
      });
    }
    setSnapshot(getToolbarSnapshot(props.editor));
  };

  const toggleStyle = (style: keyof StyleState) => {
    props.editor.focus();
    props.editor.toggleStyles({ [style]: true } as any);
    setSnapshot(getToolbarSnapshot(props.editor));
  };

  return (
    <div
      className="sticky top-0 z-20 border-b border-gray-200 bg-white/90 backdrop-blur"
      data-artifact-selection-ignore="true"
    >
      <div className="flex flex-col gap-3 px-5 py-3 lg:px-8">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {!props.isRawView ? (
              <>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-2 border-gray-200"
                      onMouseDown={(event) => event.preventDefault()}
                    >
                      <selectedBlockOption.icon className="h-4 w-4" />
                      {selectedBlockOption.label}
                      <ChevronDown className="h-4 w-4 text-gray-400" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    <DropdownMenuLabel>Turn into</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {BLOCK_FORMAT_OPTIONS.map((option) => (
                      <DropdownMenuItem
                        key={option.value}
                        onSelect={() => applyBlockFormat(option.value)}
                        className="gap-2"
                      >
                        <option.icon className="h-4 w-4" />
                        {option.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <ToolbarDivider />
                <FormattingButton
                  label="Bold"
                  icon={Bold}
                  selected={snapshot.styles.bold}
                  onClick={() => toggleStyle("bold")}
                />
                <FormattingButton
                  label="Italic"
                  icon={Italic}
                  selected={snapshot.styles.italic}
                  onClick={() => toggleStyle("italic")}
                />
                <FormattingButton
                  label="Underline"
                  icon={Underline}
                  selected={snapshot.styles.underline}
                  onClick={() => toggleStyle("underline")}
                />
                <FormattingButton
                  label="Strikethrough"
                  icon={Strikethrough}
                  selected={snapshot.styles.strike}
                  onClick={() => toggleStyle("strike")}
                />
              </>
            ) : (
              <div className="rounded-md border border-dashed border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-500">
                Raw markdown mode
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ActionsToolbar
              streamMessage={graphData.streamMessage}
              isTextSelected={graphData.selectedBlocks !== undefined}
              layout="inline"
            />
            <CustomQuickActions
              assistantId={selectedAssistant?.assistant_id}
              isTextSelected={graphData.selectedBlocks !== undefined}
              streamMessage={graphData.streamMessage}
              user={user}
              layout="inline"
            />
            <CopyText currentArtifactContent={props.currentArtifactContent} />
            <ViewRawText
              isRawView={props.isRawView}
              setIsRawView={props.setIsRawView}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <div className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1">
            <Sparkles className="h-3.5 w-3.5 text-[#359793]" />
            {graphData.selectedBlocks ? (
              <span>
                Selection ready. Use <span className="font-medium">Ask Open Canvas</span>{" "}
                to rewrite just this span.
              </span>
            ) : (
              <span>
                Type directly on the canvas, or select text to ask AI to revise
                only that section.
              </span>
            )}
          </div>
          {snapshot.selectedText ? (
            <span className="truncate text-gray-400">
              Selected: “{snapshot.selectedText.slice(0, 80)}
              {snapshot.selectedText.length > 80 ? "..." : ""}”
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
