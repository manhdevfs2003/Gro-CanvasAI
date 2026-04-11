import { Languages, BookOpen, SlidersVertical, SmilePlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { TooltipIconButton } from "@/components/ui/assistant-ui/tooltip-icon-button";
import { MagicPencilSVG } from "@/components/icons/magic_pencil";
import { GraphInput } from "@opencanvas/shared/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

export interface ActionsToolbarProps {
  streamMessage: (params: GraphInput) => Promise<void>;
  isTextSelected: boolean;
  layout?: "floating" | "inline";
}

const translateOptions: Array<{
  label: string;
  value: NonNullable<GraphInput["language"]>;
}> = [
  { label: "English", value: "english" },
  { label: "Mandarin", value: "mandarin" },
  { label: "Hindi", value: "hindi" },
  { label: "Spanish", value: "spanish" },
  { label: "French", value: "french" },
];

const readingLevelOptions: Array<{
  label: string;
  value: NonNullable<GraphInput["readingLevel"]>;
}> = [
  { label: "PhD", value: "phd" },
  { label: "College", value: "college" },
  { label: "Teenager", value: "teenager" },
  { label: "Child", value: "child" },
  { label: "Pirate", value: "pirate" },
];

const lengthOptions: Array<{
  label: string;
  value: NonNullable<GraphInput["artifactLength"]>;
}> = [
  { label: "Shortest", value: "shortest" },
  { label: "Shorter", value: "short" },
  { label: "Longer", value: "long" },
  { label: "Longest", value: "longest" },
];

export function ActionsToolbar(props: ActionsToolbarProps) {
  const layout = props.layout ?? "floating";

  const handleStream = async (input: GraphInput) => {
    await props.streamMessage(input);
  };

  const trigger =
    layout === "inline" ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label="Writing tools"
        disabled={props.isTextSelected}
        className="gap-2 border-gray-200"
      >
        <MagicPencilSVG className="h-4 w-4" />
        Writing tools
      </Button>
    ) : (
      <TooltipIconButton
        tooltip={
          props.isTextSelected
            ? "Quick actions disabled while text is selected"
            : "Writing tools"
        }
        variant="outline"
        aria-label="Writing tools"
        className={cn(
          "h-12 w-12 rounded-xl p-0",
          props.isTextSelected
            ? "cursor-default opacity-50 text-gray-400 hover:bg-background"
            : "cursor-pointer"
        )}
        delayDuration={400}
      >
        <MagicPencilSVG
          className={cn(
            "h-[26px] w-[26px]",
            props.isTextSelected
              ? "text-gray-400"
              : "transition-colors hover:text-gray-900"
          )}
        />
      </TooltipIconButton>
    );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        asChild
        disabled={props.isTextSelected}
        className={layout === "floating" ? "fixed bottom-4 right-4" : ""}
      >
        {trigger}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={layout === "inline" ? "start" : "end"} className="w-60">
        <DropdownMenuLabel>Writing tools</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => handleStream({ regenerateWithEmojis: true })}>
          <SmilePlus className="h-4 w-4" />
          Add emojis
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Languages className="h-4 w-4" />
            Translate
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-44">
            {translateOptions.map((option) => (
              <DropdownMenuItem
                key={option.value}
                onSelect={() => handleStream({ language: option.value })}
              >
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <BookOpen className="h-4 w-4" />
            Reading level
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-44">
            {readingLevelOptions.map((option) => (
              <DropdownMenuItem
                key={option.value}
                onSelect={() => handleStream({ readingLevel: option.value })}
              >
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <SlidersVertical className="h-4 w-4" />
            Adjust length
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-44">
            {lengthOptions.map((option) => (
              <DropdownMenuItem
                key={option.value}
                onSelect={() => handleStream({ artifactLength: option.value })}
              >
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
