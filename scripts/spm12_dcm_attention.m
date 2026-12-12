% Fit the five DCMs of the DCM page to the real V1, V5 and SPC series with SPM12 (for comparison with the page's
% own inversion). Reads src/data/dcm-attention.json (written by make_dcm_attention.py); inputs, regions,
% connections and confounds as in src/lib/fmri/dcm.ts; SPM12's default priors and estimation (spm_dcm_estimate).
%
% SPM12's Gauss-Newton search can stop at different optima depending on where it starts, so every model is
% estimated twice: from SPM's default starting point (the prior means) and from the estimates of the model
% without modulation. The fit with the higher free energy is kept. Writes src/data/dcm-attention-spm12.json: for
% each model, the free energy of both starts, the attention and haemodynamic parameters (posterior mean, SD and
% SPM's posterior probability), and the predicted series with the confounds removed, in the units of the page's
% scaled data (realAttentionData in src/lib/fmri/dcm.ts).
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
raw = real.y';
kOurs = 4 / max(max(raw(:)) - min(raw(:)), 4);  % the page's scaling (spmScale)
P0 = X0 * pinv(X0);
order = {'none', 'fwd', 'bwd', 'both', 'gate'};
out = struct('spm', 'SPM12 (github.com/spm/spm12, commit 03ac947)', 'models', struct());
for k = 1:numel(order)
  id = order{k};
  DCM = struct();
  DCM.a = [1 1 0; 1 1 1; 0 1 1];
  DCM.b = zeros(3, 3, 3); DCM.b(2, 1, 2) = 1;  % motion modulates V1 -> V5
  DCM.c = zeros(3, 3); DCM.c(1, 1) = 1; DCM.c(3, 3) = 1;
  DCM.d = zeros(3, 3, 0);
  switch id
    case 'fwd',  DCM.b(2, 1, 3) = 1;
    case 'bwd',  DCM.b(2, 3, 3) = 1;
    case 'both', DCM.b(2, 1, 3) = 1; DCM.b(2, 3, 3) = 1;
    case 'gate', DCM.d = zeros(3, 3, 3); DCM.d(2, 1, 3) = 1;
  end
  DCM.U.u = kron(u, ones(mt, 1)); DCM.U.dt = TR / mt; DCM.U.name = {'Photic', 'Motion', 'Attention'};
  DCM.Y.y = y; DCM.Y.dt = TR; DCM.Y.X0 = X0; DCM.Y.Q = spm_Ce(ones(1, n) * v); DCM.Y.name = {'V1', 'V5', 'SPC'};
  DCM.n = n; DCM.v = v; DCM.TE = 0.04; DCM.delays = repmat(TR / 2, n, 1);
  DCM.options = struct('nonlinear', strcmp(id, 'gate'), 'two_state', 0, 'stochastic', 0, 'centre', 0, 'nograph', 1);
  fits = {spm_dcm_estimate(DCM)};
  if ~strcmp(id, 'none')
    % Second start: the prior means, with the parameters shared with the no-modulation model set to its estimates.
    pE = spm_dcm_fmri_priors(DCM.a, DCM.b, DCM.c, DCM.d, DCM.options);
    E = base.Ep;
    pE.A = E.A; pE.C = E.C; pE.B(:, :, 2) = E.B(:, :, 2);
    pE.transit = E.transit; pE.decay = E.decay; pE.epsilon = E.epsilon;
    W = DCM; W.options.P = pE;
    fits{2} = spm_dcm_estimate(W);
  end
  Fs = cellfun(@(f) f.F, fits);
  [~, best] = max(Fs);
  R = fits{best};
  if strcmp(id, 'none'), base = R; end
  idx = spm_unvec(1:numel(spm_vec(R.Ep)), R.Ep);
  ev = full(spm_vec(R.Ep));
  cv = full(diag(R.Cp));
  par = struct('key', {}, 'value', {}, 'sd', {}, 'pp', {});
  add = @(par, key, i) [par, struct('key', key, 'value', ev(i), 'sd', sqrt(cv(i)), 'pp', 1 - spm_Ncdf(0, abs(ev(i)), cv(i)))];
  if DCM.b(2, 1, 3), par = add(par, 'ba21', idx.B(2, 1, 3)); end
  if DCM.b(2, 3, 3), par = add(par, 'ba23', idx.B(2, 3, 3)); end
  if size(DCM.d, 3) == 3, par = add(par, 'd21', idx.D(2, 1, 3)); end
  for r = 1:3, par = add(par, sprintf('tt%d', r), idx.transit(r)); end
  par = add(par, 'decay', idx.decay); par = add(par, 'eps', idx.epsilon);
  starts = {'prior', 'none'};
  m = struct('F', R.F, 'Fstarts', Fs, 'start', starts{best}, 'params', par);
  if strcmp(id, 'both')
    i = idx.B(2, 1, 3); j = idx.B(2, 3, 3);
    m.corr = full(R.Cp(i, j)) / sqrt(full(R.Cp(i, i)) * full(R.Cp(j, j)));
  end
  pred = (R.y - P0 * R.y) * (kOurs / R.Y.scale);   % confounds removed, in the page's units
  m.fit = round(pred' * 1e4) / 1e4;
  out.models.(id) = m;
  fprintf('%-5s F = %9.2f (starts: %s)', id, R.F, mat2str(Fs, 6));
  for q = par(1:end-5), fprintf('  %s %6.3f +- %.3f (Pp %.3f)', q.key, q.value, q.sd, q.pp); end
  fprintf('\n');
end
fid = fopen(fullfile('src', 'data', 'dcm-attention-spm12.json'), 'w');
fprintf(fid, '%s\n', jsonencode(out));
fclose(fid);
