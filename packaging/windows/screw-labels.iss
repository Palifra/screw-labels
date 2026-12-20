; Windows installer, made by scripts/package.ts --windows.
; Installs for the current user, so it needs no administrator. Only access from a phone asks for one, once.

#define Name "Screw Labels"
#define Server "{app}\src\server\index.ts"
#define Rule "Screw Labels"

[Setup]
AppId={{7C1D5C0B-6C0E-4C57-9C39-6D9C5E1F4A21}
AppName={#Name}
AppVersion={#Version}
AppPublisher=Palifra
AppPublisherURL=https://github.com/Palifra/screw-labels
VersionInfoVersion={#Version}
DefaultDirName={autopf}\{#Name}
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
DisableDirPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
CloseApplications=no
WizardStyle=modern
SetupIconFile=screw-labels.ico
UninstallDisplayIcon={app}\screw-labels.ico
UninstallDisplayName={#Name}
OutputBaseFilename=ScrewLabels-Setup
Compression=lzma2/max
SolidCompression=yes

[Languages]
; Texts that a translation does not have are taken from English.
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "de"; MessagesFile: "compiler:Languages\German.isl"
Name: "mk"; MessagesFile: "compiler:Default.isl,Macedonian.isl"
Name: "sr"; MessagesFile: "compiler:Default.isl,SerbianLatin.isl"

[Messages]
mk.WizardSelectTasks=Дополнителен избор
mk.SelectTasksDesc=Што сакаш уште?
mk.SelectTasksLabel2=Избери што да се постави покрај [name], па притисни Следна.
mk.WizardReady=Подготвено за инсталирање
mk.ReadyLabel1=[name] е подготвен за инсталирање на компјутерот.
mk.ReadyLabel2a=Притисни Инсталирај за да продолжиш, или Назад за да смениш нешто.
mk.ReadyLabel2b=Притисни Инсталирај за да продолжиш.
mk.WizardPreparing=Подготовка за инсталирање
mk.PreparingDesc=Се подготвува инсталирањето на [name].
mk.InstallingLabel=Почекај додека се инсталира [name].
mk.FinishedHeadingLabel=[name] е инсталиран
mk.FinishedLabel=Програмата веќе работи и ќе се пушта сама кога ќе се најавиш. Ја отвораш од менито Start.
mk.FinishedLabelNoIcons=Програмата веќе работи и ќе се пушта сама кога ќе се најавиш.
mk.ClickFinish=Притисни Заврши.
mk.ExitSetupMessage=Инсталирањето не е завршено. Ако излезеш сега, програмата нема да биде инсталирана.%n%nДа излеземе?
mk.ConfirmUninstall=Да се отстрани %1? Поставките и историјата остануваат.
en.ConfirmUninstall=Remove %1? The settings and the history stay.
de.ConfirmUninstall=%1 entfernen? Die Einstellungen und der Verlauf bleiben erhalten.
sr.ConfirmUninstall=Ukloniti %1? Podešavanja i istorija ostaju.
en.FinishedLabel=The program is already running and will start by itself when you sign in. Open it from the Start menu.
de.FinishedLabel=Das Programm läuft bereits und startet bei jeder Anmeldung von selbst. Öffnen Sie es über das Startmenü.
sr.FinishedLabel=Program već radi i pokretaće se sam kada se prijaviš. Otvara se iz menija Start.

[CustomMessages]
en.Phone=Open the program from phones and tablets on the home network (asks for an administrator)
de.Phone=Das Programm auf Handys und Tablets im Heimnetz öffnen (fragt nach einem Administrator)
mk.Phone=Отворање на програмата од телефон и таблет во домашната мрежа (бара администратор)
sr.Phone=Otvaranje programa sa telefona i tableta u kućnoj mreži (traži administratora)
en.Desktop=Icon on the desktop
de.Desktop=Symbol auf dem Desktop
mk.Desktop=Икона на работната површина
sr.Desktop=Ikona na radnoj površini
en.OpenNow=Open Screw Labels
de.OpenNow=Screw Labels öffnen
mk.OpenNow=Отвори ја програмата
sr.OpenNow=Otvori program

[Tasks]
Name: "phone"; Description: "{cm:Phone}"; GroupDescription: " "
Name: "desktop"; Description: "{cm:Desktop}"; GroupDescription: " "; Flags: unchecked

[InstallDelete]
; Files that a new version no longer has must not stay behind.
Type: filesandordirs; Name: "{app}\src"
Type: filesandordirs; Name: "{app}\dist"

[Files]
Source: "{#App}\*"; DestDir: "{app}"; Excludes: "node-version"; Flags: recursesubdirs ignoreversion
Source: "{#Node}\node.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Node}\LICENSE"; DestDir: "{app}"; DestName: "LICENSE-Node.txt"; Flags: ignoreversion
Source: "screw-labels.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
; conhost --headless: without a window.
Name: "{autoprograms}\{#Name}"; Filename: "{sys}\conhost.exe"; Parameters: "--headless ""{app}\node.exe"" ""{#Server}"" --open"; WorkingDir: "{app}"; IconFilename: "{app}\screw-labels.ico"
Name: "{autodesktop}\{#Name}"; Filename: "{sys}\conhost.exe"; Parameters: "--headless ""{app}\node.exe"" ""{#Server}"" --open"; WorkingDir: "{app}"; IconFilename: "{app}\screw-labels.ico"; Tasks: desktop
Name: "{userstartup}\{#Name}"; Filename: "{sys}\conhost.exe"; Parameters: "--headless ""{app}\node.exe"" ""{#Server}"""; WorkingDir: "{app}"; IconFilename: "{app}\screw-labels.ico"

[Run]
; Before the first start, so that Windows does not ask about the firewall by itself. Private networks, same subnet only.
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall add rule name=""{#Rule}"" dir=in action=allow protocol=TCP localport=4912 profile=private remoteip=localsubnet program=""{app}\node.exe"""; Verb: runas; Flags: shellexec waituntilterminated runhidden; Tasks: phone; Check: not HasRule
Filename: "{sys}\conhost.exe"; Parameters: "--headless ""{app}\node.exe"" ""{#Server}"""; WorkingDir: "{app}"; Flags: nowait runhidden
Filename: "{sys}\conhost.exe"; Parameters: "--headless ""{app}\node.exe"" ""{#Server}"" --open"; WorkingDir: "{app}"; Description: "{cm:OpenNow}"; Flags: postinstall nowait runhidden skipifsilent

[Code]
function HasRule: Boolean;
var
  Code: Integer;
begin
  Result := Exec(ExpandConstant('{sys}\netsh.exe'), 'advfirewall firewall show rule name="{#Rule}"', '', SW_HIDE, ewWaitUntilTerminated, Code) and (Code = 0);
end;

{ Stops only the copy of Node.js that belongs to this program. }
procedure StopProgram;
var
  Node: String;
  Code: Integer;
begin
  Node := ExpandConstant('{app}\node.exe');
  StringChangeEx(Node, '''', '''''', True);
  Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
    '-NoProfile -NonInteractive -Command "Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq ''' + Node + ''' } | ForEach-Object { $_.Kill(); $_.WaitForExit(5000) }"',
    '', SW_HIDE, ewWaitUntilTerminated, Code);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  StopProgram;
  Result := '';
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Code: Integer;
begin
  if CurUninstallStep <> usUninstall then Exit;
  StopProgram;
  if HasRule then
    ShellExec('runas', ExpandConstant('{sys}\netsh.exe'), 'advfirewall firewall delete rule name="{#Rule}"', '', SW_HIDE, ewWaitUntilTerminated, Code);
end;
