package models

type Player struct {
	Name        string `json:"name"`
	UUID        string `json:"uuid"`
	Online      bool   `json:"online"`
	IP          string `json:"ip"`
	LastOnline  int64  `json:"lastOnline"` // unix ms; 0 = online now, or never seen
	OpLevel     int    `json:"opLevel"`    // 0 = not op
	Whitelisted bool   `json:"whitelisted"`
	Banned      bool   `json:"banned"`
	BanReason   string `json:"banReason"`
	Role        string `json:"role"`     // role id; "" on a server without roles Konnekt can read
	RoleName    string `json:"roleName"` // what the role is called
	// Sessions is newest first, and only GetPlayerDetail fills it.
	Sessions []PlayerSession `json:"sessions"`
}

// PlayerSession is one visit, in unix ms. Left is 0 while it lasts.
type PlayerSession struct {
	Joined int64 `json:"joined"`
	Left   int64 `json:"left"`
}

// PlayerAccess is who may join a server and with what, beyond what each Player
// carries.
type PlayerAccess struct {
	WhitelistOn bool         `json:"whitelistOn"`
	IPBans      []IPBan      `json:"ipBans"`
	Roles       []PlayerRole `json:"roles"` // heaviest first; empty without a roles mod Konnekt can read
}

type IPBan struct {
	IP     string `json:"ip"`
	Reason string `json:"reason"`
}

type PlayerRole struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}
