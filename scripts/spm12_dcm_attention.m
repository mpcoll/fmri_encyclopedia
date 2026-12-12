% Fit the five DCMs of the DCM page to the real V1, V5 and SPC series with SPM12 (for comparison with the page's
% own inversion). Reads src/data/dcm-attention.json (written by make_dcm_attention.py); inputs, regions,
% connections and confounds as in src/lib/fmri/dcm.ts; SPM12's default priors and estimation (spm_dcm_estimate).
%
% Usage (MATLAB or Octave; SPM12 on the path): run from the repository root:
%   addpath scripts; spm12_dcm_attention
% Octave 8 lacks MATLAB's fcnchk, used by spm_bireduce; this script defines a stand-in when it is missing.
%
% Tested with SPM12 (github.com/spm/spm12, commit 03ac947) under GNU Octave 8.4.

if ~exist('fcnchk', 'file')
  d = tempname(); mkdir(d);
  fid = fopen(fullfile(d, 'fcnchk.m'), 'w');
  fprintf(fid, 'function f = fcnchk(f, varargin)\nif ischar(f), f = str2func(f); end\n');
  fclose(fid); addpath(d);
end
warning('off', 'all');
real = jsondecode(fileread(fullfile('src', 'data', 'dcm-attention.json')));
y = real.y';                                   % 360 scans x 3 regions (V1, V5, SPC)
TR = real.tr; v = real.scans; n = 3; mt = 16;
att  = [10 50 100 140 210 250 300 340];        % block onsets (scans, 0-based), 10 scans each
natt = [30 70 120 160 190 230 280 320];
stat = [80 170 260 350];
u = zeros(v, 3);                               % Photic, Motion, Attention
for s = [att natt stat], u(s+1:s+10, 1) = 1; end
for s = [att natt],      u(s+1:s+10, 2) = 1; end
for s = att,             u(s+1:s+10, 3) = 1; end
nk = floor(2 * v * TR / 128);
D = spm_dctmtx(v, nk + 1);
X0 = [ones(v, 1) D(:, 2:end)];                 % mean and cosine drifts (128 s)
models = {'fwd', 'bwd', 'both', 'none', 'gate'};
for k = 1:numel(models)
  DCM = struct();
  DCM.a = [1 1 0; 1 1 1; 0 1 1];
  DCM.b = zeros(3, 3, 3); DCM.b(2, 1, 2) = 1;  % motion modulates V1 -> V5
  DCM.c = zeros(3, 3); DCM.c(1, 1) = 1; DCM.c(3, 3) = 1;
  DCM.d = zeros(3, 3, 0);
  switch models{k}
    case 'fwd',  DCM.b(2, 1, 3) = 1;
    case 'bwd',  DCM.b(2, 3, 3) = 1;
    case 'both', DCM.b(2, 1, 3) = 1; DCM.b(2, 3, 3) = 1;
    case 'gate', DCM.d = zeros(3, 3, 3); DCM.d(2, 1, 3) = 1;
  end
  DCM.U.u = kron(u, ones(mt, 1)); DCM.U.dt = TR / mt; DCM.U.name = {'Photic', 'Motion', 'Attention'};
  DCM.Y.y = y; DCM.Y.dt = TR; DCM.Y.X0 = X0; DCM.Y.Q = spm_Ce(ones(1, n) * v); DCM.Y.name = {'V1', 'V5', 'SPC'};
  DCM.n = n; DCM.v = v; DCM.TE = 0.04; DCM.delays = repmat(TR / 2, n, 1);
  DCM.options = struct('nonlinear', strcmp(models{k}, 'gate'), 'two_state', 0, 'stochastic', 0, 'centre', 0, 'nograph', 1);
  DCM = spm_dcm_estimate(DCM);
  fprintf('%-5s F = %9.2f  attention on V1->V5 %6.3f  on SPC->V5 %6.3f', models{k}, DCM.F, DCM.Ep.B(2, 1, 3), DCM.Ep.B(2, 3, 3));
  if size(DCM.Ep.D, 3) == 3, fprintf('  gating %6.3f (Pp %.3f)', DCM.Ep.D(2, 1, 3), DCM.Pp.D(2, 1, 3)); end
  fprintf('\n');
end
