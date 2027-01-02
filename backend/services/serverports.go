package services

import (
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"os"
	"path/filepath"
)

// serverPort is one port a server listens on, and the server.properties key
// that sets it.
type serverPort struct {
	key  string
	port int
	udp  bool
}

// listenPorts reads the ports a server opens, with Minecraft's own defaults for
// the ones its file does not name.
func listenPorts(props map[string]string) []serverPort {
	ports := []serverPort{{key: "server-port", port: propInt(props, "server-port", 25565)}}
	if props["enable-rcon"] == "true" {
		ports = append(ports, serverPort{key: "rcon.port", port: propInt(props, "rcon.port", 25575)})
	}
	if props["enable-query"] == "true" {
		ports = append(ports, serverPort{key: "query.port", port: propInt(props, "query.port", 25565), udp: true})
	}
	return ports
}

// portConflict refuses a start on a port a running server already has. Left to
// Minecraft, the second server ends itself with a bind error in its own log,
// and a shared RCON port is worse: that server stays up and every command for
// it reaches the first one.
//
// shortcut: server-ip is ignored, revisit if anyone binds two servers to two
// addresses of one computer.
func (s *ServerService) portConflict(inst *serverInstance, workingDir string) error {
	path := filepath.Join(workingDir, "server.properties")
	if _, err := os.Stat(path); errors.Is(err, fs.ErrNotExist) {
		// A first run: Minecraft writes the file before it opens a port, and a
		// refusal here would name a setting the user has nowhere to change.
		return nil
	}
	props, err := readProperties(path)
	if err != nil {
		slog.Debug("server: server.properties unreadable, checking the default ports", "error", err)
	}
	for _, other := range s.runningInstances() {
		if other == inst {
			continue
		}
		other.mu.Lock()
		taken := other.ports
		other.mu.Unlock()
		for _, want := range listenPorts(props) {
			for _, have := range taken {
				if want.port == have.port && want.udp == have.udp {
					return fmt.Errorf("%s %d in server.properties is in use by %s", want.key, want.port, s.serverName(other.id))
				}
			}
		}
	}
	return nil
}
