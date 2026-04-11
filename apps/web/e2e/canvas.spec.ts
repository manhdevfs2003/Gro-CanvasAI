import { expect, test, type Page } from "@playwright/test";
import { Client } from "@langchain/langgraph-sdk";

const client = new Client({ apiUrl: "http://localhost:54367" });
const MOCK_USER_ID = "00000000-0000-0000-0000-000000000000";
const ARTIFACT_TIMEOUT_MS = 180_000;

type ArtifactContentSummary = {
  type?: "code" | "text";
  code?: string;
  fullMarkdown?: string;
  versions: number;
  currentIndex?: number;
};

async function waitForHome(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Open Canvas")).toBeVisible();
  await expect(page.getByText("What would you like to write today?")).toBeVisible(
    {
      timeout: 30_000,
    }
  );
}

async function composerInput(page: Page) {
  const input = page.locator("textarea[placeholder]").last();
  await expect(input).toBeVisible({ timeout: 30_000 });
  return input;
}

async function sendPrompt(page: Page, prompt: string) {
  const input = await composerInput(page);
  await input.fill(prompt);
  await input.press("Enter");
}

async function waitForThreadId(page: Page) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < 60_000) {
    const threadId = new URL(page.url()).searchParams.get("threadId");
    if (threadId) {
      return threadId;
    }
    await page.waitForTimeout(500);
  }

  throw new Error("Timed out waiting for threadId in the URL.");
}

async function getArtifactSummary(
  threadId: string
): Promise<ArtifactContentSummary> {
  const thread = await client.threads.get(threadId);
  const artifact = (thread.values as Record<string, any> | undefined)?.artifact;

  if (!artifact) {
    return { versions: 0 };
  }

  const currentContent = artifact.contents?.find(
    (content: Record<string, any>) => content.index === artifact.currentIndex
  );

  return {
    type: currentContent?.type,
    code: currentContent?.code,
    fullMarkdown: currentContent?.fullMarkdown,
    versions: artifact.contents?.length ?? 0,
    currentIndex: artifact.currentIndex,
  };
}

async function getThreadMessages(threadId: string) {
  const thread = await client.threads.get(threadId);
  return ((thread.values as Record<string, any> | undefined)?.messages ??
    []) as Array<Record<string, any>>;
}

async function waitForArtifactState(
  threadId: string,
  predicate: (summary: ArtifactContentSummary) => boolean,
  description: string
) {
  await expect
    .poll(
      async () => {
        try {
          const summary = await getArtifactSummary(threadId);
          return predicate(summary);
        } catch (_) {
          return false;
        }
      },
      {
        timeout: ARTIFACT_TIMEOUT_MS,
        message: description,
      }
    )
    .toBe(true);
}

async function waitForAssistantIdByName(name: string) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < 30_000) {
    const assistants = await client.assistants.search({
      graphId: "agent",
      metadata: {
        user_id: MOCK_USER_ID,
      },
      limit: 100,
    });

    const assistant = assistants.find((entry) => entry.name === name);
    if (assistant) {
      return assistant.assistant_id;
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(`Assistant ${name} should exist in LangGraph.`);
}

async function waitForReflection(assistantId: string) {
  await expect
    .poll(
      async () => {
        const item = await client.store.getItem(
          ["memories", assistantId],
          "reflection"
        );
        return Boolean(item?.value);
      },
      {
        timeout: 45_000,
        message: "Reflections should be generated for the selected assistant.",
      }
    )
    .toBe(true);
}

async function hoverCanvas(page: Page) {
  await page.mouse.move(1250, 320);
  await page.waitForTimeout(300);
}

async function selectCodeText(page: Page, targetText: string) {
  await page.evaluate((text) => {
    const lines = Array.from(
      document.querySelectorAll<HTMLElement>(".cm-content .cm-line")
    );
    const line = lines.find((entry) => entry.textContent?.includes(text));
    if (!line) {
      throw new Error(`Could not find code line containing: ${text}`);
    }

    const lineText = line.textContent ?? "";
    const startIndex = lineText.indexOf(text);
    if (startIndex === -1) {
      throw new Error(`Could not find selection text in line: ${text}`);
    }
    const endIndex = startIndex + text.length;

    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let currentOffset = 0;
    let startNode: Text | null = null;
    let endNode: Text | null = null;
    let startOffset = 0;
    let endOffset = 0;

    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const nodeText = node.textContent ?? "";
      const nextOffset = currentOffset + nodeText.length;

      if (!startNode && startIndex >= currentOffset && startIndex <= nextOffset) {
        startNode = node;
        startOffset = startIndex - currentOffset;
      }

      if (endIndex >= currentOffset && endIndex <= nextOffset) {
        endNode = node;
        endOffset = endIndex - currentOffset;
        break;
      }

      currentOffset = nextOffset;
    }

    if (!startNode || !endNode) {
      throw new Error(`Could not resolve DOM nodes for selection: ${text}`);
    }

    const selection = window.getSelection();
    if (!selection) {
      throw new Error("window.getSelection() returned null");
    }

    const range = document.createRange();
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  }, targetText);
}

async function selectRenderedText(page: Page, targetText: string) {
  await page.evaluate((text) => {
    const container = document.querySelector<HTMLElement>(".text-canvas-editor");
    if (!container) {
      throw new Error("Could not find the rendered text canvas.");
    }

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let startNode: Text | null = null;
    let endNode: Text | null = null;
    let startOffset = 0;
    let endOffset = 0;

    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const content = node.textContent ?? "";
      const startIndex = content.indexOf(text);
      if (startIndex !== -1) {
        startNode = node;
        endNode = node;
        startOffset = startIndex;
        endOffset = startIndex + text.length;
        break;
      }
    }

    if (!startNode || !endNode) {
      throw new Error(`Could not find rendered text containing: ${text}`);
    }

    const selection = window.getSelection();
    if (!selection) {
      throw new Error("window.getSelection() returned null");
    }

    const range = document.createRange();
    range.setStart(startNode, startOffset);
    range.setEnd(endNode, endOffset);
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  }, targetText);
}

async function appendTextToRenderedEditor(
  page: Page,
  anchorText: string,
  text: string
) {
  await page.getByText(anchorText, { exact: false }).last().click({
    timeout: 30_000,
  });
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type(text);
}

async function hoverComposerActions(page: Page) {
  const input = await composerInput(page);
  await input.locator("xpath=preceding-sibling::*[1]").hover();
}

async function closeMenuByButtonLabel(page: Page, buttonLabel: string) {
  const menu = page.getByRole("menu", { name: buttonLabel });
  if (!(await menu.isVisible().catch(() => false))) {
    return;
  }

  await page.keyboard.press("Escape");
  if (await menu.isVisible().catch(() => false)) {
    await page.mouse.click(900, 200);
  }
  if (await menu.isVisible().catch(() => false)) {
    await page.getByRole("button", { name: buttonLabel }).click();
  }
  await expect(menu).not.toBeVisible({ timeout: 10_000 });
}

test.describe.serial("Canvas E2E", () => {
  test("text flow covers markdown rendering and writing tools", async ({
    page,
  }) => {
    test.slow();

    const unique = `PW-TEXT-${Date.now()}`;
    const headingMarker = `${unique}-HEADING`;
    const bodyMarker = `${unique}-BODY`;
    const manualMarker = `${unique}-MANUAL`;

    await waitForHome(page);

    await page.getByRole("button", { name: "New Markdown" }).click();
    await expect(page.getByRole("button", { name: "Writing tools" })).toBeVisible(
      {
        timeout: 30_000,
      }
    );
    await expect(
      page.getByRole("heading", { name: "Quick start text" })
    ).toBeVisible({
      timeout: 30_000,
    });

    await page.getByRole("button", { name: "New chat" }).click();
    await expect(page.getByText("What would you like to write today?")).toBeVisible(
      {
        timeout: 30_000,
      }
    );

    await sendPrompt(
      page,
      `${unique} Write a short markdown note about testing. Include the exact heading "${headingMarker}" and the exact sentence "${bodyMarker}".`
    );

    const threadId = await waitForThreadId(page);

    await waitForArtifactState(
      threadId,
      (summary) =>
        summary.type === "text" &&
        summary.fullMarkdown?.includes(headingMarker) === true &&
        summary.fullMarkdown?.includes(bodyMarker) === true,
      "The markdown artifact should be created."
    );

    await expect(page.getByRole("button", { name: "Writing tools" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Custom quick actions" })
    ).toBeVisible();

    await appendTextToRenderedEditor(page, bodyMarker, manualMarker);

    await waitForArtifactState(
      threadId,
      (summary) =>
        summary.type === "text" &&
        summary.fullMarkdown?.includes(manualMarker) === true,
      "Manual edits in the rendered text editor should update the artifact."
    );

    await page.getByRole("button", { name: "View raw markdown" }).click();
    const rawMarkdown = page.locator("textarea.font-mono");
    await expect(rawMarkdown).toBeVisible({ timeout: 30_000 });
    const initialMarkdown = await rawMarkdown.inputValue();
    expect(initialMarkdown).toContain(headingMarker);
    expect(initialMarkdown).toContain(bodyMarker);
    expect(initialMarkdown).toContain(manualMarker);

    await page.getByRole("button", { name: "View rendered markdown" }).click();
    await selectRenderedText(page, bodyMarker);
    await expect(
      page.getByRole("button", { name: "Ask Open Canvas" })
    ).toBeVisible({ timeout: 30_000 });

    await waitForArtifactState(
      threadId,
      (summary) =>
        summary.type === "text" &&
        summary.fullMarkdown?.includes(bodyMarker) === true &&
        summary.fullMarkdown?.includes(manualMarker) === true,
      "The text artifact should keep the manual edits after returning to rendered mode."
    );

    await page.getByRole("button", { name: "View raw markdown" }).click();
    const updatedMarkdown = await rawMarkdown.inputValue();
    expect(updatedMarkdown).toContain(bodyMarker);
    expect(updatedMarkdown).toContain(manualMarker);
  });

  test("the initial assistant reply stays visible after later prompts", async ({
    page,
  }) => {
    test.slow();

    const unique = `PW-FIRST-REPLY-${Date.now()}`;

    await waitForHome(page);
    await sendPrompt(
      page,
      `${unique} Write a short bedtime story about a brave little robot.`
    );

    const threadId = await waitForThreadId(page);

    await waitForArtifactState(
      threadId,
      (summary) =>
        summary.type === "text" &&
        summary.fullMarkdown?.toLowerCase().includes("robot") === true,
      "The first text artifact should be created."
    );

    let firstAssistantSnippet = "";
    await expect
      .poll(
        async () => {
          const threadMessages = await getThreadMessages(threadId);
          const firstAssistant = threadMessages.find(
            (message) => message.type === "ai"
          );
          const content =
            typeof firstAssistant?.content === "string"
              ? firstAssistant.content.trim()
              : "";

          firstAssistantSnippet = content ? content.slice(0, 60) : "";
          return Boolean(firstAssistantSnippet);
        },
        {
          timeout: ARTIFACT_TIMEOUT_MS,
          message: "The first assistant followup should be persisted.",
        }
      )
      .toBe(true);

    await expect(page.getByText(firstAssistantSnippet, { exact: false })).toBeVisible({
      timeout: 30_000,
    });

    await sendPrompt(page, "Make it a bit longer.");

    await expect
      .poll(
        async () => {
          const threadMessages = await getThreadMessages(threadId);
          return threadMessages.filter((message) => message.type === "ai").length;
        },
        {
          timeout: ARTIFACT_TIMEOUT_MS,
          message: "A second assistant followup should be persisted.",
        }
      )
      .toBeGreaterThanOrEqual(2);

    await expect(page.getByText(firstAssistantSnippet, { exact: false })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("code flow covers canvas render, updates, versions, collapse, and history", async ({
    page,
  }) => {
    test.slow();

    const unique = `PW-CODE-${Date.now()}`;
    const initialMarker = `${unique}-INITIAL`;
    const updateMarker = `${unique}-UPDATE`;

    await waitForHome(page);
    await sendPrompt(
      page,
      `${unique} Create a React TODO app as a single TSX file. Include the exact code comment // ${initialMarker}.`
    );

    const threadId = await waitForThreadId(page);

    await waitForArtifactState(
      threadId,
      (summary) =>
        summary.type === "code" && summary.code?.includes(initialMarker) === true,
      "The initial code artifact should be created."
    );

    await expect(page.getByRole("button", { name: "Code tools" })).toBeVisible();
    await expect(page.locator(".cm-content")).toContainText(initialMarker, {
      timeout: 30_000,
    });

    await sendPrompt(
      page,
      `Update the current artifact by replacing the exact code comment // ${initialMarker} with // ${updateMarker}. Do not keep ${initialMarker} anywhere in the file.`
    );

    await waitForArtifactState(
      threadId,
      (summary) =>
        summary.type === "code" &&
        summary.versions >= 2 &&
        summary.code?.includes(updateMarker) === true &&
        summary.code?.includes(initialMarker) === false,
      "The updated code artifact should create a new version."
    );

    await expect(page.locator(".cm-content")).toContainText(updateMarker, {
      timeout: 30_000,
    });
    await expect(page.locator(".cm-content")).not.toContainText(initialMarker, {
      timeout: 30_000,
    });

    const previousVersionButton = page.getByRole("button", {
      name: /^Previous/,
    });
    const nextVersionButton = page.getByRole("button", {
      name: /^Next/,
    });

    await expect(previousVersionButton).toBeEnabled({ timeout: 30_000 });
    await previousVersionButton.click();
    await expect(page.locator(".cm-content")).toContainText(initialMarker, {
      timeout: 30_000,
    });
    await expect(page.locator(".cm-content")).not.toContainText(updateMarker, {
      timeout: 30_000,
    });

    await nextVersionButton.click();
    await expect(page.locator(".cm-content")).toContainText(updateMarker, {
      timeout: 30_000,
    });

    await page.getByRole("button", { name: "Collapse Chat" }).click();
    await expect(page.getByRole("button", { name: "Expand Chat" })).toBeVisible();
    await page.getByRole("button", { name: "Expand Chat" }).click();
    await expect(page.getByRole("button", { name: "Collapse Chat" })).toBeVisible();

    await page.getByRole("button", { name: "New chat" }).click();
    await expect(page.getByText("What would you like to write today?")).toBeVisible(
      {
        timeout: 30_000,
      }
    );

    await page.getByRole("button", { name: "History" }).click();
    await expect(page.getByText("Chat History")).toBeVisible();
    await page.getByRole("button", { name: new RegExp(unique) }).click();

    await expect(page.getByRole("button", { name: "Code tools" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.locator(".cm-content")).toContainText(updateMarker, {
      timeout: 30_000,
    });
  });

  test("ask open canvas updates the selected code block", async ({ page }) => {
    test.slow();

    const unique = `PW-SELECT-${Date.now()}`;
    const selectedLine = `const city = "${unique}";`;
    const updatedLine = `const selectedCity = "${unique}";`;

    await waitForHome(page);
    await sendPrompt(
      page,
      `${unique} Create a tiny JavaScript function that contains the exact line ${selectedLine}`
    );

    const threadId = await waitForThreadId(page);

    await waitForArtifactState(
      threadId,
      (summary) =>
        summary.type === "code" && summary.code?.includes(selectedLine) === true,
      "The code artifact for Ask Open Canvas should be created."
    );

    await expect(page.locator(".cm-content")).toContainText(selectedLine, {
      timeout: 30_000,
    });

    await selectCodeText(page, selectedLine);
    await expect(
      page.getByRole("button", { name: "Ask Open Canvas" })
    ).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Ask Open Canvas" }).click();

    const askCanvasInput = page.getByPlaceholder("Ask Open Canvas...");
    await expect(askCanvasInput).toBeVisible({ timeout: 30_000 });
    await askCanvasInput.fill(
      `Replace the selected line with exactly ${updatedLine} and do not change any other line.`
    );
    await askCanvasInput.press("Enter");

    await waitForArtifactState(
      threadId,
      (summary) =>
        summary.type === "code" &&
        summary.versions >= 2 &&
        summary.code?.includes(updatedLine) === true &&
        summary.code?.includes(selectedLine) === false,
      "Ask Open Canvas should create a new code version from the selection."
    );

    await expect(page.locator(".cm-content")).toContainText(updatedLine, {
      timeout: 30_000,
    });
  });

  test("assistant creation, custom quick actions, and reflections work end-to-end", async ({
    page,
  }) => {
    test.slow();

    const unique = `PW-ASSISTANT-${Date.now()}`;
    const assistantName = `${unique}-NAME`;
    const actionName = `${unique}-ACTION`;
    const artifactMarker = `${unique}-ARTIFACT`;
    const actionMarker = `${unique}-CUSTOM`;

    await waitForHome(page);

    await hoverComposerActions(page);
    await page.getByRole("button", { name: "Change assistant" }).click();
    await page.getByRole("menuitem", { name: /^New$/ }).click();

    const assistantDialog = page.getByRole("dialog");
    await assistantDialog.getByLabel("Name").fill(assistantName);
    await assistantDialog.getByRole("button", { name: "Save" }).click();
    await expect(assistantDialog).not.toBeVisible({ timeout: 30_000 });

    await hoverComposerActions(page);
    await page.getByRole("button", { name: "Change assistant" }).click();
    await expect(page.getByText(assistantName)).toBeVisible({ timeout: 30_000 });
    await closeMenuByButtonLabel(page, "Change assistant");

    await sendPrompt(
      page,
      `${unique} Create a short JavaScript utility module and include the exact string ${artifactMarker} in a comment.`
    );

    const threadId = await waitForThreadId(page);

    await waitForArtifactState(
      threadId,
      (summary) =>
        summary.type === "code" && summary.code?.includes(artifactMarker) === true,
      "The assistant-specific artifact should be created."
    );

    const assistantId = await waitForAssistantIdByName(assistantName);

    await page.getByRole("button", { name: "Custom quick actions" }).click();
    await page.getByRole("menuitem", { name: /^New$/ }).click();

    const quickActionDialog = page.getByRole("dialog");
    await quickActionDialog.getByLabel("Name").fill(actionName);
    await quickActionDialog
      .getByPlaceholder("Given the following text...")
      .fill(
        `Append the exact string ${actionMarker} to the artifact as a code comment without removing the existing code.`
      );
    await quickActionDialog.getByRole("button", { name: "Save" }).click();
    await expect(quickActionDialog).not.toBeVisible({ timeout: 30_000 });

    const customActionItem = page.getByRole("menuitem", { name: actionName });
    if (!(await customActionItem.isVisible())) {
      await page.getByRole("button", { name: "Custom quick actions" }).click();
    }
    await customActionItem.click();

    await waitForArtifactState(
      threadId,
      (summary) =>
        summary.type === "code" &&
        summary.versions >= 2 &&
        summary.code?.includes(actionMarker) === true,
      "The custom quick action should update the artifact."
    );

    await expect(page.locator(".cm-content")).toContainText(actionMarker, {
      timeout: 30_000,
    });

    await waitForReflection(assistantId);
  });
});
