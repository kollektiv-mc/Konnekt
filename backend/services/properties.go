package services

import (
	"bufio"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// errMultilineProperty is writeProperty's answer to a value carrying a line
// break. The file is one key=value per line, so a break would write the rest
// of the value as a line of its own. Refused rather than stripped so the
// caller learns nothing was written.
var errMultilineProperty = errors.New("property value must be a single line")

// writeProperty updates a single key in a Java-style key=value properties file,
// preserving all other lines and comments. Appends the key if not found.
func writeProperty(path, key, value string) error {
	if strings.ContainsAny(key, "\r\n") || strings.ContainsAny(value, "\r\n") {
		return errMultilineProperty
	}

	f, err := os.Open(path)
	if err != nil && !os.IsNotExist(err) {
		return err
	}

	var lines []string
	found := false
	if f != nil {
		scanner := bufio.NewScanner(f)
		for scanner.Scan() {
			line := scanner.Text()
			trimmed := strings.TrimSpace(line)
			if trimmed != "" && !strings.HasPrefix(trimmed, "#") {
				k, _, ok := strings.Cut(trimmed, "=")
				if ok && strings.TrimSpace(k) == key {
					lines = append(lines, key+"="+value)
					found = true
					continue
				}
			}
			lines = append(lines, line)
		}
		f.Close()
		if err := scanner.Err(); err != nil {
			return err
		}
	}

	if !found {
		lines = append(lines, key+"="+value)
	}

	return writeFileAtomic(path, []byte(strings.Join(lines, "\n")+"\n"), 0644)
}

// readProperties parses a Java-style key=value properties file.
// Blank lines and lines beginning with # are skipped.
// Returns an empty map (no error) if the file does not exist.
func readProperties(path string) (map[string]string, error) {
	f, err := os.Open(path)
	if os.IsNotExist(err) {
		return map[string]string{}, nil
	}
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return parseProperties(f)
}

// activeWorldPath is the folder of the world the server in workingDir loads.
func activeWorldPath(workingDir string) (string, error) {
	props, err := readProperties(filepath.Join(workingDir, "server.properties"))
	if err != nil {
		return "", err
	}
	levelName := props["level-name"]
	if levelName == "" {
		levelName = "world"
	}
	return filepath.Join(workingDir, levelName), nil
}

// parseProperties is readProperties' parser, split out so a caller that already
// holds an open file (maxPlayersOnDisk, which must parse the very handle it
// took its stamp from) reads it with the same rules rather than a second copy.
func parseProperties(r io.Reader) (map[string]string, error) {
	props := make(map[string]string)
	scanner := bufio.NewScanner(r)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		props[strings.TrimSpace(k)] = strings.TrimSpace(v)
	}
	return props, scanner.Err()
}
