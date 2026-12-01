import { App, Editor, MarkdownView, Notice, Plugin, PluginSettingTab, Setting, Menu, setIcon, setTooltip } from "obsidian";

const NUM_COLORS = 5;
const NUM_COMMANDS = NUM_COLORS*2;

const MARKUP_ICON = "palette"
const COLOR_ICON = "paintbrush";
const HIGHLIGHT_ICON = "highlighter";
const REMOVE_ICON = "remove-formatting";

const MARKUP_STRING = "Markup"
const COLOR_STRING = "Color with " + MARKUP_STRING
const HIGHLIGHT_STRING = "Highlight with " + MARKUP_STRING
const REMOVE_STRING = "Remove " + MARKUP_STRING + " formatting"

interface markup_plugin_settings {
    Colors: [string, string][]; // name, text color
    HighlightColors: [string, string, string][]; // name, text color, background color
}

const DEFAULT_SETTINGS: markup_plugin_settings = {
    Colors: [
        [ "Red",    "#FF0A0A" ],
        [ "Green",  "#00C800" ],
        [ "Orange", "#DD7700" ],
        [ "Yellow", "#FFFF00" ],
        [ "Teal",   "#00FFFF" ]
    ],

    HighlightColors: [
        [ "Black on Yellow", "#000000", "#FFFF00" ],
        [ "Black on Green",  "#000000", "#00FF00" ],
        [ "White on Red",    "#FFFFFF", "#FF0000" ],
        [ "Black on Teal",   "#000000", "#00FFFF" ],
        [ "White on Purple", "#FFFFFF", "#FF00FF" ]
    ]
}

export default class MarkupPlugin extends Plugin {
    Settings: markup_plugin_settings;
    BoldSelected: boolean = false;
    ItalicSelected: boolean = false;

    CommandIDs: string[] = new Array(NUM_COMMANDS).fill("");
    
    async onload() {
        await this.loadSettings();

        // Toggle Bold status
        this.addCommand({
            id: "markup-toggle-bold",
            name: "Toggle bold status",
            editorCallback: () => {
                this.BoldSelected = !this.BoldSelected;
                new Notice(MARKUP_STRING + ": Bold status " + ((this.BoldSelected)? "ON" : "OFF"));
            }
        });
        this.addCommand({
            id: "markup-toggle-italic",
            name: "Toggle italic status",
            editorCallback: () => {
                this.ItalicSelected = !this.ItalicSelected;
                new Notice(MARKUP_STRING + ": Italic status " + ((this.ItalicSelected)? "ON" : "OFF"));
            }
        });

	    this.RegisterCommands();

        // Context Menu
        this.registerEvent(
            this.app.workspace.on("editor-menu", (menu, editor, view) => {

                menu.addItem((MarkupMenu) => {
                    MarkupMenu.setIcon(MARKUP_ICON);
                    MarkupMenu.setTitle(MARKUP_STRING);

                    const SubMenu = (MarkupMenu as any ).setSubmenu();
                    this.AddBoldMenuItem(SubMenu, null);
                    this.AddItalicMenuItem(SubMenu, null);
                    SubMenu.addSeparator();
                    this.AddColorMenuItems(SubMenu);
                    SubMenu.addSeparator();
                    this.AddHighlightMenuItems(SubMenu);
                });
                
                if (editor.somethingSelected()) {
                    menu.addItem((RemoveMarkup) => {
                        RemoveMarkup
                            .setTitle(REMOVE_STRING)
                            .setIcon(REMOVE_ICON)
                            .onClick(() => {
                                this.RemoveSelectedTextMarkup();
                            })
                    });
                }
                
            })
        );   
        
        // Status Bar
        {

            // Colored Text
            {
                const ColorStatusBarItem = this.addStatusBarItem();
                setIcon(ColorStatusBarItem, COLOR_ICON);
                setTooltip(ColorStatusBarItem, COLOR_STRING,
                           { placement: "top" });
                ColorStatusBarItem.classList.add("mod-clickable");
                ColorStatusBarItem.addEventListener("click", this.OpenColorMenu);
                (ColorStatusBarItem as any).Plugin = this;
            }

            // Highlighted Text
            {
                const HighlightStatusBarItem = this.addStatusBarItem();
                setIcon(HighlightStatusBarItem, HIGHLIGHT_ICON);
                setTooltip(HighlightStatusBarItem, HIGHLIGHT_STRING,
                           { placement: "top" });
                HighlightStatusBarItem.classList.add("mod-clickable");
                HighlightStatusBarItem.addEventListener("click", this.OpenHighlightMenu);
                (HighlightStatusBarItem as any).Plugin = this;
            }

            // Remove markup
            {
                this.addCommand({
                    id: "markup-remove-markup",
                    name: REMOVE_STRING,
                    editorCallback: () => {
                        this.RemoveSelectedTextMarkup();
                    }
                });

                const RemoveMarkupStatusBarItem = this.addStatusBarItem();
                setIcon(RemoveMarkupStatusBarItem, REMOVE_ICON);
                setTooltip(RemoveMarkupStatusBarItem, REMOVE_STRING,
                           { placement: "top" });
                RemoveMarkupStatusBarItem.classList.add("mod-clickable");
                RemoveMarkupStatusBarItem.addEventListener("click", this.OpenRemoveMarkupMenu);
                (RemoveMarkupStatusBarItem as any).Plugin = this;
            }

        }

        // This adds a settings tab so the user can configure various aspects of the plugin
        this.addSettingTab(new MarkupSettingTab(this.app, this));

    }

    onunload() {

    }

    async loadSettings() {
        this.Settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    }

    async saveSettings() {
        await this.saveData(this.Settings);
    }

    RegisterCommands() {
	    for (let CommandIndex = 0;
	         CommandIndex < NUM_COMMANDS;
	         ++CommandIndex) {
	        if (this.CommandIDs[CommandIndex]) {
		        this.removeCommand(this.CommandIDs[CommandIndex]);
	        }
	    }

	    for (let ColorIndex = 0;
             ColorIndex < NUM_COLORS;
             ++ColorIndex) {
            this.addCommand({
                id: "markup-color-text-" + (ColorIndex + 1),
                name: COLOR_STRING + " (" + this.Settings.Colors[ColorIndex][0] + ")",
                editorCallback: () => {
                    this.ColorSelectedText(this.Settings.Colors[ColorIndex]);
                }
            });
        }

	    for (let HighlightIndex = 0;
             HighlightIndex < NUM_COLORS;
             ++HighlightIndex) {
            this.addCommand({
                id: "markup-highlight-text-" + (HighlightIndex + 1),
                name: HIGHLIGHT_STRING + " (" + this.Settings.HighlightColors[HighlightIndex][0] + ")",
                editorCallback: () => {
                    this.HighlightSelectedText(this.Settings.HighlightColors[HighlightIndex]);
                }
            });
        }
    }
    
    GetEditor()
    {
        const Workspace = this.app.workspace;
        if (!Workspace) {
            return null;
        }

	    if (!Workspace.activeEditor) {
            return null;
        }
        
	    const EditorObj = Workspace.activeEditor.editor;
	    if (!EditorObj) {
	        return null;
	    }

	    return EditorObj;
    }

    GetSelectionPositions()
    {
        const EditorV = this.GetEditor();
        if (!EditorV) {
            return [{}, {}];
        }
        
        // TODO: Handle multiple cursors
        const SelectStartP = EditorV.getCursor("from");
        const SelectEndP = EditorV.getCursor("to");
        return [ EditorV.getCursor("from"),
                 EditorV.getCursor("to"),
                 EditorV.getCursor("anchor"),
                 EditorV.getCursor("head"),
               ]
    }

    RemoveSelectedTextMarkup()
    {
        // Verify we have a selection
        const EditorV = this.GetEditor();
        if (!EditorV) {
            return;
        }
        if (!EditorV.somethingSelected()) {
            return;
        }
	    
        // Our search queries
        const PrefixRegex = /<span style="[^"]*">/g;
        const PostfixRegex = "</span>";

        // Loop through our selections
	    let NewSelections = [];
	    for (let SelectionID = 0;
	         SelectionID < EditorV.listSelections().length;
	         ++SelectionID) {
            // Make sure this is even unmarkup-able
	        const Selections = EditorV.listSelections();
	        const ThisSelection = Selections[SelectionID];
	        const Anchor = ThisSelection.anchor;
	        const Head = ThisSelection.head;
	        const From = (Anchor.line > Head.line || Anchor.ch > Head.ch)? Head : Anchor;
	        const To = (Anchor.line > Head.line || Anchor.ch > Head.ch)? Anchor : Head;

	        const CurSelection = EditorV.getRange(From, To);
	        const Hits = CurSelection.match(PrefixRegex);
	        if (!Hits) {
		        return;
	        }
	        
	        const NumHits = Hits.length;
	        if (!NumHits) {
		        return;
	        }
	        
            // Demarkup the text
            const NewString = (CurSelection.replaceAll(PrefixRegex, "")).replaceAll(PostfixRegex, "");
            EditorV.replaceRange(NewString, From, To);
	    }
    }

    MarkupSelectedText(ColorStr: string, HighlightStr: string)
    {
	    // Verify we have a selection
        const EditorV = this.GetEditor();
        if (!EditorV) {
            return;
        }
        if (!EditorV.somethingSelected()) {
            new Notice("No text selected!");
            return;
        }

        // Clear existing markup
        this.RemoveSelectedTextMarkup();

        // Build our style string
        const Bold = this.BoldSelected;
        const Italic = this.ItalicSelected;
        const BoldStr = Bold? "font-weight:bold;" : "";
        const ItalicStr = Italic? "font-style:italic;" : "";
        const StyleStr = ColorStr + HighlightStr + BoldStr + ItalicStr;

	    // Loop through our selections
	    for (let SelectionID = 0;
	         SelectionID < EditorV.listSelections().length;
	         ++SelectionID) {
	        // Re-grab the current selections every loop, since replaceRange will move the text around
	        const Selections = EditorV.listSelections();
	        const ThisSelection = Selections[SelectionID];
	        const Anchor = ThisSelection.anchor;
	        const Head = ThisSelection.head;
	        const From = (Anchor.line > Head.line || Anchor.ch > Head.ch)? Head : Anchor;
	        const To = (Anchor.line > Head.line || Anchor.ch > Head.ch)? Anchor : Head;

            // Replace this selection
            const Prefix = "<span style=\"" + StyleStr + "\">";
            const CurSelection = EditorV.getRange(From, To);
            const Postfix = "</span>";
	        EditorV.replaceRange(Prefix + CurSelection + Postfix, From, To);
	    }

        // Bump the cursor forward one if there is room
	    // This makes it so we don't have to see the markup after it is applied
	    let NewSelections = [];
	    const Selections = EditorV.listSelections();
	    for (let SelectionID = 0;
	         SelectionID < Selections.length;
	         ++SelectionID) {
	        const ThisSelection = Selections[SelectionID];
            const Head = ThisSelection.head;
	        const CurP = Head.ch;
	        let Line = Head.line;
            let NewP = (CurP >= EditorV.getLine(Line).length)? CurP : CurP + 1;
            if (NewP == CurP && Line != EditorV.lastLine()) { // We are at the end of the line, but there's one below us
		        NewP = 0;
		        ++Line;
            }
	        
	        const NewHead = {ch: NewP, line: Line};
	        NewSelections.push({anchor: NewHead, head: NewHead});
	    }

	    EditorV.setSelections(NewSelections, 0);
    }
    
    ColorSelectedText(Color: string[])
    {
	    const ColorStr = "color:" + Color[1] + ";";
	    this.MarkupSelectedText(ColorStr, "");
    }

    HighlightSelectedText(Colors: string[])
    {
	    const ColorStr = "color:" + Colors[1] + ";";
        const HighlightStr = "background:" + Colors[2] + "BB;";
	    this.MarkupSelectedText(ColorStr, HighlightStr);
    }

    AddBoldMenuItem(ParentMenu: Menu, Event: any)
    {
        const EditorV = this.GetEditor();
        if (EditorV == null) {
            return;
        }
        
        const EditorDOM = (EditorV as any).containerEl;
        ParentMenu.addItem((BoldElement) =>
            {
                BoldElement
                    .setIcon("bold")
                    .setTitle("Bold")
                    .setChecked(this.BoldSelected)
                    .onClick(() => {
                        this.BoldSelected = !this.BoldSelected;
                        BoldElement.setChecked(this.BoldSelected);
                        if (!this.BoldSelected) {
                            // Workaround for a bug with checkmark toggling.
                            // If we uncheck, disown the icon element.
                            (BoldElement as any).checkIconEl = null;
                        }
                        if (Event != null) { // Keep the menu open.
                            if ((ParentMenu as any).type == "Color") {
                                this.OpenColorMenu(Event);
                            } else {
                                this.OpenHighlightMenu(Event);
                            }
                        }
                    })
            }
        );
    }

    AddItalicMenuItem(ParentMenu: Menu, Event: any)
    {
        ParentMenu.addItem((ItalicElement) =>
            {
                ItalicElement
                    .setIcon("italic")
                    .setTitle("Italic")
                    .setChecked(this.ItalicSelected)
                    .onClick(() => {
                        this.ItalicSelected = !this.ItalicSelected;
                        ItalicElement.setChecked(this.ItalicSelected);
                        if (!this.ItalicSelected) {
                            // Workaround for a bug with checkmark toggling.
                            // If we uncheck, disown the icon element.
                            (ItalicElement as any).checkIconEl = null;
                        }
                        if (Event != null) { // Keep the menu open.
                            if ((ParentMenu as any).type == "Color") {
                                this.OpenColorMenu(Event);
                            } else {
                                this.OpenHighlightMenu(Event);
                            }
                        }
                    })
            }
        );
    }

    AddColorMenuItems(ParentMenu: Menu)
    {
        const Editor = this.GetEditor();
        if (Editor != null && Editor.somethingSelected()) {
            
            ParentMenu.addSeparator();

            for (let ColorIndex = 0;
                 ColorIndex < NUM_COLORS;
                 ++ColorIndex) {
                ParentMenu.addItem((ColorItem) =>
                    {
                        ColorItem
                            .setIcon("case-sensitive")
                            .setTitle(this.Settings.Colors[ColorIndex][0])
                            .setChecked(false)
                            .onClick(() => {
                                this.ColorSelectedText(this.Settings.Colors[ColorIndex]);
                                Editor.focus();
                            });
                        (ColorItem as any).iconEl.style.color = this.Settings.Colors[ColorIndex][1];
                    }
                );
            }
            
        }
    }
    
    AddHighlightMenuItems(ParentMenu: Menu)
    {
        const Editor = this.GetEditor();
        if (Editor != null && Editor.somethingSelected()) {
            
            ParentMenu.addSeparator();

            for (let HighlightIndex = 0;
                 HighlightIndex < NUM_COLORS;
                 ++HighlightIndex) {
                ParentMenu.addItem((HighlightItem) =>
                    {
                        HighlightItem
                            .setIcon("case-sensitive")
                            .setTitle(this.Settings.HighlightColors[HighlightIndex][0])
                            .setChecked(false)
                            .onClick(() => {
                                this.HighlightSelectedText(this.Settings.HighlightColors[HighlightIndex]);
                                Editor.focus();
                            });
                        (HighlightItem as any).iconEl.style.color = this.Settings.HighlightColors[HighlightIndex][1];
                        (HighlightItem as any).iconEl.style.backgroundColor = this.Settings.HighlightColors[HighlightIndex][2];
                    }
                );
            }
            
        }
    }

    AddColorMenu(ParentMenu: Menu, Event: any)
    {
        const PluginV = (this as any).Plugin ?? this;
        (PluginV as any).AddBoldMenuItem(ParentMenu, Event);
        PluginV.AddItalicMenuItem(ParentMenu, Event);
        PluginV.AddColorMenuItems(ParentMenu);        
    }

    AddHighlightMenu(ParentMenu: Menu, Event: any)
    {
        const PluginV = (this as any).Plugin ?? this;
        PluginV.AddBoldMenuItem(ParentMenu, Event);
        PluginV.AddItalicMenuItem(ParentMenu, Event);
        PluginV.AddHighlightMenuItems(ParentMenu);
    }
    
    OpenColorMenu(Event: any)
    {        
        const PluginV = (this as any).Plugin ?? this;
        const ColorMenu = new Menu();
        (ColorMenu as any).type = "Color";
        PluginV.AddColorMenu(ColorMenu, Event);
        ColorMenu.showAtMouseEvent(Event);
    }

    OpenHighlightMenu(Event: any)
    {
        const PluginV = (this as any).Plugin ?? this;
        const HighlightMenu = new Menu();
        (HighlightMenu as any).type = "Highlight";
        PluginV.AddHighlightMenu(HighlightMenu, Event);
        HighlightMenu.showAtMouseEvent(Event);
    }

    OpenRemoveMarkupMenu(Event: any)
    {
        const PluginV = (this as any).Plugin ?? this;
        const EditorV = PluginV.GetEditor();
        if (!EditorV) {
            return;
        }

        if (!EditorV.somethingSelected()) {
            return;
        }

        EditorV.focus();
        PluginV.RemoveSelectedTextMarkup();
    }
}

class MarkupSettingTab extends PluginSettingTab {
    PluginObj: MarkupPlugin;

    constructor(AppObj: App, PluginObj: MarkupPlugin) {
        super(AppObj, PluginObj);
        this.PluginObj = PluginObj;
    }

    display(): void {
        const {containerEl} = this;

        containerEl.empty();

        // Color palette settings
        {
            new Setting(containerEl)
                .setName("Color Palette")
                .setDesc("Set the available colored text menu options.")
                .setHeading();

            for (let ColorIndex = 0;
                 ColorIndex < NUM_COLORS;
                 ++ColorIndex) {
                new Setting(containerEl)
                    .setName("Color " + (ColorIndex + 1))
                    .addExtraButton((ExtraButton) =>
                        ExtraButton
                            .setIcon("rotate-ccw")
			                .setTooltip("Restore default", { placement: "top" })
                            .onClick(async () => {
                                this.PluginObj.Settings.Colors[ColorIndex] =
                                    DEFAULT_SETTINGS.Colors[ColorIndex];
                                await this.PluginObj.saveSettings();
                                this.display(); // Refresh the page
                            })
                    )
                    .addTextArea((ColorPicker) =>
                        ColorPicker
                            .setValue(this.PluginObj.Settings.Colors[ColorIndex][0])
                            .onChange(async (Value) => {
                                this.PluginObj.Settings.Colors[ColorIndex][0] = Value;
                                await this.PluginObj.saveSettings();
				                this.PluginObj.RegisterCommands();
                            })
                    )
		            .addColorPicker((ColorPicker) =>
                        ColorPicker
                            .setValue(this.PluginObj.Settings.Colors[ColorIndex][1])
                            .onChange(async (Value) => {
                                this.PluginObj.Settings.Colors[ColorIndex][1] = Value;
                                await this.PluginObj.saveSettings();
                            })
                    );
            }
        }

        // Highlight palette settings
        {
            new Setting(containerEl)
                .setName("Highlight Palette")
                .setDesc("Set the available highlighter menu options. Left value is the text color, right is the background.")
                .setHeading();

            for (let HighlightIndex = 0;
                 HighlightIndex < NUM_COLORS;
                 ++HighlightIndex) {
                new Setting(containerEl)
                    .setName("Highlight " + (HighlightIndex + 1))
                    .addExtraButton((ExtraButton) =>
                        ExtraButton
                            .setIcon("rotate-ccw")
			                .setTooltip("Restore default", { placement: "top" })
                            .onClick(async () => {
                                this.PluginObj.Settings.HighlightColors[HighlightIndex] =
                                    DEFAULT_SETTINGS.HighlightColors[HighlightIndex]
                                await this.PluginObj.saveSettings();
                                this.display(); // Refresh the page
                            })
                    )
                    .addTextArea((HighlightPicker) =>
                        HighlightPicker
                            .setValue(this.PluginObj.Settings.HighlightColors[HighlightIndex][0])
                            .onChange(async (Value) => {
                                this.PluginObj.Settings.HighlightColors[HighlightIndex][0] = Value;
                                await this.PluginObj.saveSettings();
				                this.PluginObj.RegisterCommands();
                            })
                    )
                    .addColorPicker((HighlightPicker) =>
                        HighlightPicker
                            .setValue(this.PluginObj.Settings.HighlightColors[HighlightIndex][1])
                            .onChange(async (Value) => {
                                this.PluginObj.Settings.HighlightColors[HighlightIndex][1] = Value;
                                await this.PluginObj.saveSettings();
                            })
                    )
                    .addColorPicker((HighlightPicker) =>
                        HighlightPicker
                            .setValue(this.PluginObj.Settings.HighlightColors[HighlightIndex][2])
                            .onChange(async (Value) => {
                                this.PluginObj.Settings.HighlightColors[HighlightIndex][2] = Value;
                                await this.PluginObj.saveSettings();
                            })
                    );
            }
        }

    }
}
