export namespace models {
	
	export class AppSettings {
	    theme: string;
	    skinId: string;
	    accentColor: string;
	    successColor: string;
	    warningColor: string;
	    dangerColor: string;
	    backgroundStyle: string;
	    autoStartActiveServer: boolean;
	    confirmBeforeStop: boolean;
	    stopGraceSeconds: number;
	    consoleBufferLines: number;
	    consoleTimestamps: boolean;
	    desktopOn: Record<string, boolean>;
	    toastsOff: Record<string, boolean>;
	    schedulerPaletteCollapsed: boolean;
	    schedulerPaletteClosedCategories: Record<string, boolean>;
	    schedulerPaletteOpenGroups: Record<string, boolean>;
	    schedulerCurvedEdges: boolean;
	    schedulerSnapToGrid: boolean;
	    consoleQuickCommandsCollapsed: boolean;
	    classicTileFaces: boolean;
	    navClosedSections: Record<string, boolean>;
	    checkUpdatesOnStartup: boolean;
	    updateChannel: string;
	    crateOrder: string[];
	    navWidth: number;
	    smoothScrolling: boolean;
	    fonts: Record<string, string>;
	    webviewGpu: string;
	
	    static createFrom(source: any = {}) {
	        return new AppSettings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.theme = source["theme"];
	        this.skinId = source["skinId"];
	        this.accentColor = source["accentColor"];
	        this.successColor = source["successColor"];
	        this.warningColor = source["warningColor"];
	        this.dangerColor = source["dangerColor"];
	        this.backgroundStyle = source["backgroundStyle"];
	        this.autoStartActiveServer = source["autoStartActiveServer"];
	        this.confirmBeforeStop = source["confirmBeforeStop"];
	        this.stopGraceSeconds = source["stopGraceSeconds"];
	        this.consoleBufferLines = source["consoleBufferLines"];
	        this.consoleTimestamps = source["consoleTimestamps"];
	        this.desktopOn = source["desktopOn"];
	        this.toastsOff = source["toastsOff"];
	        this.schedulerPaletteCollapsed = source["schedulerPaletteCollapsed"];
	        this.schedulerPaletteClosedCategories = source["schedulerPaletteClosedCategories"];
	        this.schedulerPaletteOpenGroups = source["schedulerPaletteOpenGroups"];
	        this.schedulerCurvedEdges = source["schedulerCurvedEdges"];
	        this.schedulerSnapToGrid = source["schedulerSnapToGrid"];
	        this.consoleQuickCommandsCollapsed = source["consoleQuickCommandsCollapsed"];
	        this.classicTileFaces = source["classicTileFaces"];
	        this.navClosedSections = source["navClosedSections"];
	        this.checkUpdatesOnStartup = source["checkUpdatesOnStartup"];
	        this.updateChannel = source["updateChannel"];
	        this.crateOrder = source["crateOrder"];
	        this.navWidth = source["navWidth"];
	        this.smoothScrolling = source["smoothScrolling"];
	        this.fonts = source["fonts"];
	        this.webviewGpu = source["webviewGpu"];
	    }
	}
	export class AttrValue {
	    name: string;
	    value: string;
	    type: string;
	    writable: boolean;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new AttrValue(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.value = source["value"];
	        this.type = source["type"];
	        this.writable = source["writable"];
	        this.error = source["error"];
	    }
	}
	export class AuthenticatorSetup {
	    uri: string;
	    secret: string;
	
	    static createFrom(source: any = {}) {
	        return new AuthenticatorSetup(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.uri = source["uri"];
	        this.secret = source["secret"];
	    }
	}
	export class AuthenticatorState {
	    enrolled: boolean;
	    stepUp: boolean;
	
	    static createFrom(source: any = {}) {
	        return new AuthenticatorState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.enrolled = source["enrolled"];
	        this.stepUp = source["stepUp"];
	    }
	}
	export class Backup {
	    filename: string;
	    createdAt: number;
	    sizeBytes: number;
	    displayName: string;
	    tags: string[];
	    kind: string;
	    world?: string;
	    lodsSkipped?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Backup(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.filename = source["filename"];
	        this.createdAt = source["createdAt"];
	        this.sizeBytes = source["sizeBytes"];
	        this.displayName = source["displayName"];
	        this.tags = source["tags"];
	        this.kind = source["kind"];
	        this.world = source["world"];
	        this.lodsSkipped = source["lodsSkipped"];
	    }
	}
	export class FieldWhen {
	    key: string;
	    values: string[];
	
	    static createFrom(source: any = {}) {
	        return new FieldWhen(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.values = source["values"];
	    }
	}
	export class FieldOption {
	    label: string;
	    value: string;
	
	    static createFrom(source: any = {}) {
	        return new FieldOption(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.label = source["label"];
	        this.value = source["value"];
	    }
	}
	export class ConfigField {
	    key: string;
	    label: string;
	    type: string;
	    default?: any;
	    required?: boolean;
	    options?: FieldOption[];
	    showWhen?: FieldWhen;
	    row?: string;
	
	    static createFrom(source: any = {}) {
	        return new ConfigField(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.key = source["key"];
	        this.label = source["label"];
	        this.type = source["type"];
	        this.default = source["default"];
	        this.required = source["required"];
	        this.options = this.convertValues(source["options"], FieldOption);
	        this.showWhen = this.convertValues(source["showWhen"], FieldWhen);
	        this.row = source["row"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class DataPort {
	    id: string;
	    label: string;
	    type: string;
	
	    static createFrom(source: any = {}) {
	        return new DataPort(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.label = source["label"];
	        this.type = source["type"];
	    }
	}
	export class BlockDef {
	    id: string;
	    category: string;
	    label: string;
	    description: string;
	    isTrigger: boolean;
	    controlInputs: string[];
	    controlOutputs: string[];
	    dataInputs: DataPort[];
	    dataOutputs: DataPort[];
	    configSchema: ConfigField[];
	    source: string;
	    primitive?: string;
	    group?: string;
	    timeoutSeconds?: number;
	    effects?: string[];
	
	    static createFrom(source: any = {}) {
	        return new BlockDef(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.category = source["category"];
	        this.label = source["label"];
	        this.description = source["description"];
	        this.isTrigger = source["isTrigger"];
	        this.controlInputs = source["controlInputs"];
	        this.controlOutputs = source["controlOutputs"];
	        this.dataInputs = this.convertValues(source["dataInputs"], DataPort);
	        this.dataOutputs = this.convertValues(source["dataOutputs"], DataPort);
	        this.configSchema = this.convertValues(source["configSchema"], ConfigField);
	        this.source = source["source"];
	        this.primitive = source["primitive"];
	        this.group = source["group"];
	        this.timeoutSeconds = source["timeoutSeconds"];
	        this.effects = source["effects"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class CommandLink {
	    source: string;
	    id: string;
	    revision: number;
	    status: string;
	
	    static createFrom(source: any = {}) {
	        return new CommandLink(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.source = source["source"];
	        this.id = source["id"];
	        this.revision = source["revision"];
	        this.status = source["status"];
	    }
	}
	export class CommandButton {
	    id: string;
	    label: string;
	    kind: string;
	    value: string;
	    group?: string;
	    link?: CommandLink;
	
	    static createFrom(source: any = {}) {
	        return new CommandButton(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.label = source["label"];
	        this.kind = source["kind"];
	        this.value = source["value"];
	        this.group = source["group"];
	        this.link = this.convertValues(source["link"], CommandLink);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class CommandButtonSet {
	    seeded: boolean;
	    items: CommandButton[];
	
	    static createFrom(source: any = {}) {
	        return new CommandButtonSet(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.seeded = source["seeded"];
	        this.items = this.convertValues(source["items"], CommandButton);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	export class ConfigFile {
	    relPath: string;
	    name: string;
	    category: string;
	    source: string;
	    format: string;
	    sizeBytes: number;
	    modified: number;
	
	    static createFrom(source: any = {}) {
	        return new ConfigFile(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.relPath = source["relPath"];
	        this.name = source["name"];
	        this.category = source["category"];
	        this.source = source["source"];
	        this.format = source["format"];
	        this.sizeBytes = source["sizeBytes"];
	        this.modified = source["modified"];
	    }
	}
	export class RemoteGrant {
	    id: string;
	    client: string;
	    redirect: string;
	    scopes: string[];
	    createdAt: number;
	    lastUsed: number;
	    expiresAt: number;
	
	    static createFrom(source: any = {}) {
	        return new RemoteGrant(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.client = source["client"];
	        this.redirect = source["redirect"];
	        this.scopes = source["scopes"];
	        this.createdAt = source["createdAt"];
	        this.lastUsed = source["lastUsed"];
	        this.expiresAt = source["expiresAt"];
	    }
	}
	export class ConnectorsState {
	    enabled: boolean;
	    url: string;
	    grants: RemoteGrant[];
	
	    static createFrom(source: any = {}) {
	        return new ConnectorsState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.enabled = source["enabled"];
	        this.url = source["url"];
	        this.grants = this.convertValues(source["grants"], RemoteGrant);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ConsoleLine {
	    timestamp: string;
	    line: string;
	    source: string;
	    outcome: string;
	
	    static createFrom(source: any = {}) {
	        return new ConsoleLine(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.timestamp = source["timestamp"];
	        this.line = source["line"];
	        this.source = source["source"];
	        this.outcome = source["outcome"];
	    }
	}
	export class CurseForgeStatus {
	    keySet: boolean;
	    builtIn: boolean;
	
	    static createFrom(source: any = {}) {
	        return new CurseForgeStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.keySet = source["keySet"];
	        this.builtIn = source["builtIn"];
	    }
	}
	
	export class Destination {
	    id: string;
	    name: string;
	    endpoint: string;
	    region: string;
	    bucket: string;
	    prefix: string;
	    publicBaseUrl: string;
	    accessKeyId: string;
	    secretSet: boolean;
	    privateLink: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Destination(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.endpoint = source["endpoint"];
	        this.region = source["region"];
	        this.bucket = source["bucket"];
	        this.prefix = source["prefix"];
	        this.publicBaseUrl = source["publicBaseUrl"];
	        this.accessKeyId = source["accessKeyId"];
	        this.secretSet = source["secretSet"];
	        this.privateLink = source["privateLink"];
	    }
	}
	export class DestinationTestResult {
	    ok: boolean;
	    status: string;
	    message: string;
	
	    static createFrom(source: any = {}) {
	        return new DestinationTestResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.ok = source["ok"];
	        this.status = source["status"];
	        this.message = source["message"];
	    }
	}
	export class Position {
	    x: number;
	    y: number;
	
	    static createFrom(source: any = {}) {
	        return new Position(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.x = source["x"];
	        this.y = source["y"];
	    }
	}
	export class Edge {
	    id: string;
	    kind: string;
	    source: string;
	    sourcePort: string;
	    target: string;
	    targetPort: string;
	    waypoints?: Position[];
	
	    static createFrom(source: any = {}) {
	        return new Edge(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.kind = source["kind"];
	        this.source = source["source"];
	        this.sourcePort = source["sourcePort"];
	        this.target = source["target"];
	        this.targetPort = source["targetPort"];
	        this.waypoints = this.convertValues(source["waypoints"], Position);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	export class Node {
	    id: string;
	    type: string;
	    config: Record<string, any>;
	    position: Position;
	
	    static createFrom(source: any = {}) {
	        return new Node(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.type = source["type"];
	        this.config = source["config"];
	        this.position = this.convertValues(source["position"], Position);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Graph {
	    id: string;
	    name: string;
	    serverId: string;
	    enabled: boolean;
	    nodes: Node[];
	    edges: Edge[];
	    createdAt: number;
	    updatedAt: number;
	
	    static createFrom(source: any = {}) {
	        return new Graph(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.serverId = source["serverId"];
	        this.enabled = source["enabled"];
	        this.nodes = this.convertValues(source["nodes"], Node);
	        this.edges = this.convertValues(source["edges"], Edge);
	        this.createdAt = source["createdAt"];
	        this.updatedAt = source["updatedAt"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class GraphWarning {
	    nodeId: string;
	    text: string;
	
	    static createFrom(source: any = {}) {
	        return new GraphWarning(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.nodeId = source["nodeId"];
	        this.text = source["text"];
	    }
	}
	export class IPBan {
	    ip: string;
	    reason: string;
	
	    static createFrom(source: any = {}) {
	        return new IPBan(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.ip = source["ip"];
	        this.reason = source["reason"];
	    }
	}
	export class InstalledMod {
	    fileName: string;
	    displayName: string;
	    iconUrl: string;
	    modId: string;
	    source: string;
	    provider: string;
	    projectId: string;
	    versionId: string;
	    versionNumber: string;
	    loader: string;
	    targetFolder: string;
	    enabled: boolean;
	    sizeBytes: number;
	    installedAt: number;
	    clientOnly: boolean;
	    pack: boolean;
	
	    static createFrom(source: any = {}) {
	        return new InstalledMod(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.fileName = source["fileName"];
	        this.displayName = source["displayName"];
	        this.iconUrl = source["iconUrl"];
	        this.modId = source["modId"];
	        this.source = source["source"];
	        this.provider = source["provider"];
	        this.projectId = source["projectId"];
	        this.versionId = source["versionId"];
	        this.versionNumber = source["versionNumber"];
	        this.loader = source["loader"];
	        this.targetFolder = source["targetFolder"];
	        this.enabled = source["enabled"];
	        this.sizeBytes = source["sizeBytes"];
	        this.installedAt = source["installedAt"];
	        this.clientOnly = source["clientOnly"];
	        this.pack = source["pack"];
	    }
	}
	export class KommandsSavedCommand {
	    id: string;
	    revision: number;
	    label: string;
	    command: string;
	    updatedAt: number;
	
	    static createFrom(source: any = {}) {
	        return new KommandsSavedCommand(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.revision = source["revision"];
	        this.label = source["label"];
	        this.command = source["command"];
	        this.updatedAt = source["updatedAt"];
	    }
	}
	export class KommandsStatus {
	    installed: boolean;
	    path: string;
	    unsupported: boolean;
	    version: number;
	    error: string;
	    savedCount: number;
	    linkedCount: number;
	    rejected: number;
	    brokenCount: number;
	    changedCount: number;
	
	    static createFrom(source: any = {}) {
	        return new KommandsStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.installed = source["installed"];
	        this.path = source["path"];
	        this.unsupported = source["unsupported"];
	        this.version = source["version"];
	        this.error = source["error"];
	        this.savedCount = source["savedCount"];
	        this.linkedCount = source["linkedCount"];
	        this.rejected = source["rejected"];
	        this.brokenCount = source["brokenCount"];
	        this.changedCount = source["changedCount"];
	    }
	}
	export class LayoutPreset {
	    name: string;
	    layout: string;
	
	    static createFrom(source: any = {}) {
	        return new LayoutPreset(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.layout = source["layout"];
	    }
	}
	export class LoaderStatus {
	    loader: string;
	    installedVersion: string;
	    mcVersion: string;
	    source: string;
	    managed: boolean;
	    reason: string;
	
	    static createFrom(source: any = {}) {
	        return new LoaderStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.loader = source["loader"];
	        this.installedVersion = source["installedVersion"];
	        this.mcVersion = source["mcVersion"];
	        this.source = source["source"];
	        this.managed = source["managed"];
	        this.reason = source["reason"];
	    }
	}
	export class LoaderUpdateRequest {
	    serverId: string;
	    version: string;
	    fullBackup: boolean;
	
	    static createFrom(source: any = {}) {
	        return new LoaderUpdateRequest(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.serverId = source["serverId"];
	        this.version = source["version"];
	        this.fullBackup = source["fullBackup"];
	    }
	}
	export class LoaderVersion {
	    version: string;
	    mcVersion: string;
	    stable: boolean;
	    latest: boolean;
	
	    static createFrom(source: any = {}) {
	        return new LoaderVersion(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.version = source["version"];
	        this.mcVersion = source["mcVersion"];
	        this.stable = source["stable"];
	        this.latest = source["latest"];
	    }
	}
	export class LocalMCPState {
	    enabled: boolean;
	    running: boolean;
	    addr: string;
	    command: string;
	    executable: string;
	
	    static createFrom(source: any = {}) {
	        return new LocalMCPState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.enabled = source["enabled"];
	        this.running = source["running"];
	        this.addr = source["addr"];
	        this.command = source["command"];
	        this.executable = source["executable"];
	    }
	}
	export class ModDependency {
	    projectId: string;
	    versionId: string;
	    dependencyType: string;
	
	    static createFrom(source: any = {}) {
	        return new ModDependency(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.projectId = source["projectId"];
	        this.versionId = source["versionId"];
	        this.dependencyType = source["dependencyType"];
	    }
	}
	export class ModGalleryImg {
	    url: string;
	    title: string;
	    description: string;
	    featured: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ModGalleryImg(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.title = source["title"];
	        this.description = source["description"];
	        this.featured = source["featured"];
	    }
	}
	export class ModProject {
	    id: string;
	    slug: string;
	    title: string;
	    description: string;
	    body: string;
	    iconUrl: string;
	    author: string;
	    projectType: string;
	    downloads: number;
	    follows: number;
	    dateModified: string;
	    categories: string[];
	    gallery: ModGalleryImg[];
	    clientOnly: boolean;
	    source: string;
	    pageUrl: string;
	    manualDownload: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ModProject(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.slug = source["slug"];
	        this.title = source["title"];
	        this.description = source["description"];
	        this.body = source["body"];
	        this.iconUrl = source["iconUrl"];
	        this.author = source["author"];
	        this.projectType = source["projectType"];
	        this.downloads = source["downloads"];
	        this.follows = source["follows"];
	        this.dateModified = source["dateModified"];
	        this.categories = source["categories"];
	        this.gallery = this.convertValues(source["gallery"], ModGalleryImg);
	        this.clientOnly = source["clientOnly"];
	        this.source = source["source"];
	        this.pageUrl = source["pageUrl"];
	        this.manualDownload = source["manualDownload"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ModSearchResult {
	    hits: ModProject[];
	    total: number;
	    offset: number;
	
	    static createFrom(source: any = {}) {
	        return new ModSearchResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.hits = this.convertValues(source["hits"], ModProject);
	        this.total = source["total"];
	        this.offset = source["offset"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ModSyncRecord {
	    id: string;
	    appliedAt: number;
	    packName: string;
	    packVersion: string;
	    fingerprint: string;
	    added: number;
	    updated: number;
	    removed: number;
	    disabled: number;
	    rolledBack: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ModSyncRecord(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.appliedAt = source["appliedAt"];
	        this.packName = source["packName"];
	        this.packVersion = source["packVersion"];
	        this.fingerprint = source["fingerprint"];
	        this.added = source["added"];
	        this.updated = source["updated"];
	        this.removed = source["removed"];
	        this.disabled = source["disabled"];
	        this.rolledBack = source["rolledBack"];
	    }
	}
	export class ModSyncRow {
	    action: string;
	    fileName: string;
	    from?: string;
	    name: string;
	    key: string;
	    side: string;
	    reason: string;
	    note?: string;
	
	    static createFrom(source: any = {}) {
	        return new ModSyncRow(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.action = source["action"];
	        this.fileName = source["fileName"];
	        this.from = source["from"];
	        this.name = source["name"];
	        this.key = source["key"];
	        this.side = source["side"];
	        this.reason = source["reason"];
	        this.note = source["note"];
	    }
	}
	export class ModSyncPlan {
	    serverID: string;
	    planId: string;
	    packName: string;
	    packVersion: string;
	    minecraft: string;
	    loader: string;
	    loaderVersion: string;
	    fingerprint: string;
	    rows: ModSyncRow[];
	    blockers: string[];
	    warnings: string[];
	    added: number;
	    updated: number;
	    removed: number;
	    disabled: number;
	    kept: number;
	    adopted: number;
	    skipped: number;
	    upToDate: boolean;
	    last?: ModSyncRecord;
	
	    static createFrom(source: any = {}) {
	        return new ModSyncPlan(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.serverID = source["serverID"];
	        this.planId = source["planId"];
	        this.packName = source["packName"];
	        this.packVersion = source["packVersion"];
	        this.minecraft = source["minecraft"];
	        this.loader = source["loader"];
	        this.loaderVersion = source["loaderVersion"];
	        this.fingerprint = source["fingerprint"];
	        this.rows = this.convertValues(source["rows"], ModSyncRow);
	        this.blockers = source["blockers"];
	        this.warnings = source["warnings"];
	        this.added = source["added"];
	        this.updated = source["updated"];
	        this.removed = source["removed"];
	        this.disabled = source["disabled"];
	        this.kept = source["kept"];
	        this.adopted = source["adopted"];
	        this.skipped = source["skipped"];
	        this.upToDate = source["upToDate"];
	        this.last = this.convertValues(source["last"], ModSyncRecord);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	export class PackSource {
	    serverID: string;
	    format: string;
	    location: string;
	    address: string;
	    exclude: string[];
	    include: string[];
	
	    static createFrom(source: any = {}) {
	        return new PackSource(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.serverID = source["serverID"];
	        this.format = source["format"];
	        this.location = source["location"];
	        this.address = source["address"];
	        this.exclude = source["exclude"];
	        this.include = source["include"];
	    }
	}
	export class ModSyncState {
	    source?: PackSource;
	    history: ModSyncRecord[];
	
	    static createFrom(source: any = {}) {
	        return new ModSyncState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.source = this.convertValues(source["source"], PackSource);
	        this.history = this.convertValues(source["history"], ModSyncRecord);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ModUpdateInfo {
	    fileName: string;
	    updateAvailable: boolean;
	    latestVersionId: string;
	    latestVersionNumber: string;
	
	    static createFrom(source: any = {}) {
	        return new ModUpdateInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.fileName = source["fileName"];
	        this.updateAvailable = source["updateAvailable"];
	        this.latestVersionId = source["latestVersionId"];
	        this.latestVersionNumber = source["latestVersionNumber"];
	    }
	}
	export class ModVersion {
	    id: string;
	    projectId: string;
	    name: string;
	    versionNumber: string;
	    versionType: string;
	    gameVersions: string[];
	    loaders: string[];
	    fileName: string;
	    fileUrl: string;
	    sha512: string;
	    sha1: string;
	    pageUrl: string;
	    fileSize: number;
	    dependencies: ModDependency[];
	    datePublished: string;
	    clientOnly: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ModVersion(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.projectId = source["projectId"];
	        this.name = source["name"];
	        this.versionNumber = source["versionNumber"];
	        this.versionType = source["versionType"];
	        this.gameVersions = source["gameVersions"];
	        this.loaders = source["loaders"];
	        this.fileName = source["fileName"];
	        this.fileUrl = source["fileUrl"];
	        this.sha512 = source["sha512"];
	        this.sha1 = source["sha1"];
	        this.pageUrl = source["pageUrl"];
	        this.fileSize = source["fileSize"];
	        this.dependencies = this.convertValues(source["dependencies"], ModDependency);
	        this.datePublished = source["datePublished"];
	        this.clientOnly = source["clientOnly"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class NamedTunnel {
	    hostname: string;
	    port: number;
	    tokenSet: boolean;
	
	    static createFrom(source: any = {}) {
	        return new NamedTunnel(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.hostname = source["hostname"];
	        this.port = source["port"];
	        this.tokenSet = source["tokenSet"];
	    }
	}
	
	export class NodePreview {
	    nodeId: string;
	    attributes: AttrValue[];
	    console: string[];
	    ok: boolean;
	
	    static createFrom(source: any = {}) {
	        return new NodePreview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.nodeId = source["nodeId"];
	        this.attributes = this.convertValues(source["attributes"], AttrValue);
	        this.console = source["console"];
	        this.ok = source["ok"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class NodeRunRecord {
	    nodeId: string;
	    type: string;
	    status: string;
	    firedPort: string;
	    startedAt: number;
	    finishedAt: number;
	    error?: string;
	    downtimeMs?: number;
	    warning?: string;
	
	    static createFrom(source: any = {}) {
	        return new NodeRunRecord(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.nodeId = source["nodeId"];
	        this.type = source["type"];
	        this.status = source["status"];
	        this.firedPort = source["firedPort"];
	        this.startedAt = source["startedAt"];
	        this.finishedAt = source["finishedAt"];
	        this.error = source["error"];
	        this.downtimeMs = source["downtimeMs"];
	        this.warning = source["warning"];
	    }
	}
	
	export class PlayerSession {
	    joined: number;
	    left: number;
	
	    static createFrom(source: any = {}) {
	        return new PlayerSession(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.joined = source["joined"];
	        this.left = source["left"];
	    }
	}
	export class Player {
	    name: string;
	    uuid: string;
	    online: boolean;
	    ip: string;
	    lastOnline: number;
	    opLevel: number;
	    whitelisted: boolean;
	    banned: boolean;
	    banReason: string;
	    role: string;
	    roleName: string;
	    sessions: PlayerSession[];
	
	    static createFrom(source: any = {}) {
	        return new Player(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.uuid = source["uuid"];
	        this.online = source["online"];
	        this.ip = source["ip"];
	        this.lastOnline = source["lastOnline"];
	        this.opLevel = source["opLevel"];
	        this.whitelisted = source["whitelisted"];
	        this.banned = source["banned"];
	        this.banReason = source["banReason"];
	        this.role = source["role"];
	        this.roleName = source["roleName"];
	        this.sessions = this.convertValues(source["sessions"], PlayerSession);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class PlayerRole {
	    id: string;
	    name: string;
	
	    static createFrom(source: any = {}) {
	        return new PlayerRole(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	    }
	}
	export class PlayerAccess {
	    whitelistOn: boolean;
	    ipBans: IPBan[];
	    roles: PlayerRole[];
	
	    static createFrom(source: any = {}) {
	        return new PlayerAccess(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.whitelistOn = source["whitelistOn"];
	        this.ipBans = this.convertValues(source["ipBans"], IPBan);
	        this.roles = this.convertValues(source["roles"], PlayerRole);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	export class ReleaseNoteSection {
	    title: string;
	    items: string[];
	
	    static createFrom(source: any = {}) {
	        return new ReleaseNoteSection(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.title = source["title"];
	        this.items = source["items"];
	    }
	}
	export class ReleaseNote {
	    version: string;
	    snapshot: boolean;
	    url: string;
	    publishedAt: string;
	    sections: ReleaseNoteSection[];
	
	    static createFrom(source: any = {}) {
	        return new ReleaseNote(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.version = source["version"];
	        this.snapshot = source["snapshot"];
	        this.url = source["url"];
	        this.publishedAt = source["publishedAt"];
	        this.sections = this.convertValues(source["sections"], ReleaseNoteSection);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class ReleaseNotes {
	    releases: ReleaseNote[];
	    fetchedAt: string;
	    stale: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ReleaseNotes(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.releases = this.convertValues(source["releases"], ReleaseNote);
	        this.fetchedAt = source["fetchedAt"];
	        this.stale = source["stale"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TunnelState {
	    status: string;
	    url: string;
	    error: string;
	    percent: number;
	    version: string;
	    named: NamedTunnel;
	
	    static createFrom(source: any = {}) {
	        return new TunnelState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.status = source["status"];
	        this.url = source["url"];
	        this.error = source["error"];
	        this.percent = source["percent"];
	        this.version = source["version"];
	        this.named = this.convertValues(source["named"], NamedTunnel);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class RemoteApproval {
	    id: string;
	    device: string;
	    method: string;
	    reason: string;
	    args: string[];
	    requestedAt: number;
	    expiresAt: number;
	
	    static createFrom(source: any = {}) {
	        return new RemoteApproval(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.device = source["device"];
	        this.method = source["method"];
	        this.reason = source["reason"];
	        this.args = source["args"];
	        this.requestedAt = source["requestedAt"];
	        this.expiresAt = source["expiresAt"];
	    }
	}
	export class RemotePendingDevice {
	    id: string;
	    code: string;
	    userAgent: string;
	    requestedAt: number;
	
	    static createFrom(source: any = {}) {
	        return new RemotePendingDevice(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.code = source["code"];
	        this.userAgent = source["userAgent"];
	        this.requestedAt = source["requestedAt"];
	    }
	}
	export class RemoteDevice {
	    id: string;
	    name: string;
	    approvedAt: number;
	    lastSeen: number;
	    sessions: number;
	
	    static createFrom(source: any = {}) {
	        return new RemoteDevice(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.approvedAt = source["approvedAt"];
	        this.lastSeen = source["lastSeen"];
	        this.sessions = source["sessions"];
	    }
	}
	export class RemoteAccessState {
	    passwordSet: boolean;
	    running: boolean;
	    addr: string;
	    clients: number;
	    devices: RemoteDevice[];
	    pendingDevices: RemotePendingDevice[];
	    approvals: RemoteApproval[];
	    tunnel: TunnelState;
	    connectors: ConnectorsState;
	    localMcp: LocalMCPState;
	    authenticator: AuthenticatorState;
	
	    static createFrom(source: any = {}) {
	        return new RemoteAccessState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.passwordSet = source["passwordSet"];
	        this.running = source["running"];
	        this.addr = source["addr"];
	        this.clients = source["clients"];
	        this.devices = this.convertValues(source["devices"], RemoteDevice);
	        this.pendingDevices = this.convertValues(source["pendingDevices"], RemotePendingDevice);
	        this.approvals = this.convertValues(source["approvals"], RemoteApproval);
	        this.tunnel = this.convertValues(source["tunnel"], TunnelState);
	        this.connectors = this.convertValues(source["connectors"], ConnectorsState);
	        this.localMcp = this.convertValues(source["localMcp"], LocalMCPState);
	        this.authenticator = this.convertValues(source["authenticator"], AuthenticatorState);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	
	export class ResolvedDependency {
	    projectId: string;
	    projectTitle: string;
	    version: ModVersion;
	    required: boolean;
	    alreadyInstalled: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ResolvedDependency(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.projectId = source["projectId"];
	        this.projectTitle = source["projectTitle"];
	        this.version = this.convertValues(source["version"], ModVersion);
	        this.required = source["required"];
	        this.alreadyInstalled = source["alreadyInstalled"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class RunRecord {
	    id: string;
	    graphId: string;
	    graphName: string;
	    trigger: string;
	    startedAt: number;
	    finishedAt: number;
	    status: string;
	    error?: string;
	    nodes: NodeRunRecord[];
	
	    static createFrom(source: any = {}) {
	        return new RunRecord(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.graphId = source["graphId"];
	        this.graphName = source["graphName"];
	        this.trigger = source["trigger"];
	        this.startedAt = source["startedAt"];
	        this.finishedAt = source["finishedAt"];
	        this.status = source["status"];
	        this.error = source["error"];
	        this.nodes = this.convertValues(source["nodes"], NodeRunRecord);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ServerConfig {
	    id: string;
	    name: string;
	    jarPath: string;
	    jvmArgs: string[];
	    workingDir: string;
	    mcVersion: string;
	    loader: string;
	    loaderVersion: string;
	
	    static createFrom(source: any = {}) {
	        return new ServerConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.jarPath = source["jarPath"];
	        this.jvmArgs = source["jvmArgs"];
	        this.workingDir = source["workingDir"];
	        this.mcVersion = source["mcVersion"];
	        this.loader = source["loader"];
	        this.loaderVersion = source["loaderVersion"];
	    }
	}
	export class ServerStatus {
	    running: boolean;
	    state: string;
	    uptime: string;
	    players: number;
	    maxPlayers: number;
	    tps: number;
	    ramUsed: number;
	    ramTotal: number;
	
	    static createFrom(source: any = {}) {
	        return new ServerStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.running = source["running"];
	        this.state = source["state"];
	        this.uptime = source["uptime"];
	        this.players = source["players"];
	        this.maxPlayers = source["maxPlayers"];
	        this.tps = source["tps"];
	        this.ramUsed = source["ramUsed"];
	        this.ramTotal = source["ramTotal"];
	    }
	}
	export class ServerStopped {
	    expected: boolean;
	    exitCode: number;
	
	    static createFrom(source: any = {}) {
	        return new ServerStopped(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.expected = source["expected"];
	        this.exitCode = source["exitCode"];
	    }
	}
	export class ServerSummary {
	    mcVersion: string;
	    loader: string;
	    workingDir: string;
	    launchFile: string;
	    running: boolean;
	    loaderVersion: string;
	    loaderSource: string;
	
	    static createFrom(source: any = {}) {
	        return new ServerSummary(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.mcVersion = source["mcVersion"];
	        this.loader = source["loader"];
	        this.workingDir = source["workingDir"];
	        this.launchFile = source["launchFile"];
	        this.running = source["running"];
	        this.loaderVersion = source["loaderVersion"];
	        this.loaderSource = source["loaderSource"];
	    }
	}
	export class SnapshotLinkResult {
	    private: boolean;
	    link: string;
	    message: string;
	    oldLinkStillWorks: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SnapshotLinkResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.private = source["private"];
	        this.link = source["link"];
	        this.message = source["message"];
	        this.oldLinkStillWorks = source["oldLinkStillWorks"];
	    }
	}
	export class StatsSnapshot {
	    timestamp: number;
	    tps: number;
	    ramUsedMB: number;
	    ramTotalMB: number;
	    cpuPercent: number;
	    players: number;
	
	    static createFrom(source: any = {}) {
	        return new StatsSnapshot(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.timestamp = source["timestamp"];
	        this.tps = source["tps"];
	        this.ramUsedMB = source["ramUsedMB"];
	        this.ramTotalMB = source["ramTotalMB"];
	        this.cpuPercent = source["cpuPercent"];
	        this.players = source["players"];
	    }
	}
	
	export class UpdateAsset {
	    name: string;
	    downloadUrl: string;
	    size: number;
	
	    static createFrom(source: any = {}) {
	        return new UpdateAsset(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.downloadUrl = source["downloadUrl"];
	        this.size = source["size"];
	    }
	}
	export class UpdateInfo {
	    currentVersion: string;
	    latestVersion: string;
	    updateAvailable: boolean;
	    channel: string;
	    releaseUrl: string;
	    releaseNotes: string;
	    publishedAt: string;
	    assets: UpdateAsset[];
	    packageManaged: boolean;
	
	    static createFrom(source: any = {}) {
	        return new UpdateInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.currentVersion = source["currentVersion"];
	        this.latestVersion = source["latestVersion"];
	        this.updateAvailable = source["updateAvailable"];
	        this.channel = source["channel"];
	        this.releaseUrl = source["releaseUrl"];
	        this.releaseNotes = source["releaseNotes"];
	        this.publishedAt = source["publishedAt"];
	        this.assets = this.convertValues(source["assets"], UpdateAsset);
	        this.packageManaged = source["packageManaged"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class WorldDimension {
	    kind: string;
	    path: string;
	    size: number;
	    modified: number;
	
	    static createFrom(source: any = {}) {
	        return new WorldDimension(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.kind = source["kind"];
	        this.path = source["path"];
	        this.size = source["size"];
	        this.modified = source["modified"];
	    }
	}
	export class WorldMeta {
	    found: boolean;
	    levelName: string;
	    version: string;
	    gameMode: string;
	    difficulty: string;
	    hardcore: boolean;
	    lastPlayed: number;
	    seed: string;
	    spawnX: number;
	    spawnY: number;
	    spawnZ: number;
	
	    static createFrom(source: any = {}) {
	        return new WorldMeta(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.found = source["found"];
	        this.levelName = source["levelName"];
	        this.version = source["version"];
	        this.gameMode = source["gameMode"];
	        this.difficulty = source["difficulty"];
	        this.hardcore = source["hardcore"];
	        this.lastPlayed = source["lastPlayed"];
	        this.seed = source["seed"];
	        this.spawnX = source["spawnX"];
	        this.spawnY = source["spawnY"];
	        this.spawnZ = source["spawnZ"];
	    }
	}
	export class WorldSystem {
	    name: string;
	    active: boolean;
	    totalSize: number;
	    modified: number;
	    dimensions: WorldDimension[];
	    meta: WorldMeta;
	
	    static createFrom(source: any = {}) {
	        return new WorldSystem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.active = source["active"];
	        this.totalSize = source["totalSize"];
	        this.modified = source["modified"];
	        this.dimensions = this.convertValues(source["dimensions"], WorldDimension);
	        this.meta = this.convertValues(source["meta"], WorldMeta);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace services {
	
	export class InstallerInfo {
	    isInstaller: boolean;
	    loader: string;
	    version: string;
	    mcVersion: string;
	
	    static createFrom(source: any = {}) {
	        return new InstallerInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.isInstaller = source["isInstaller"];
	        this.loader = source["loader"];
	        this.version = source["version"];
	        this.mcVersion = source["mcVersion"];
	    }
	}

}

